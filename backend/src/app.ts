import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import swaggerUi from 'swagger-ui-express';
import { getEnv } from './config/env';
import { query } from './db/pool';
import { openApiSpec } from './docs/openapi';
import { errorHandler } from './middleware/errors';
import { adminRouter } from './routes/admin';
import { appointmentsRouter } from './routes/appointments';
import { authRouter } from './routes/auth';
import { billingRouter } from './routes/billing';
import { catalogRouter } from './routes/catalog';
import { labRouter } from './routes/lab';
import { patientsRouter } from './routes/patients';

export function createApp(): express.Express {
  const app = express();
  const env = getEnv();

  app.set('trust proxy', 1);
  app.use(helmet({ contentSecurityPolicy: false }));
  app.use(
    cors({
      origin: env.FRONTEND_ORIGIN.split(',').map((o) => o.trim()),
      credentials: true,
    })
  );
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());

  app.get('/api/health', async (_req, res) => {
    try {
      await query('SELECT 1');
      res.json({ status: 'ok', database: 'connected', time: new Date().toISOString() });
    } catch {
      res.status(503).json({ status: 'error', database: 'disconnected' });
    }
  });

  app.get('/api/docs.json', (_req, res) => {
    res.json(openApiSpec);
  });
  const swaggerSetup = swaggerUi.setup(openApiSpec, {
    customSiteTitle: 'BD Diagnostic Center API',
  });
  const docsHtml = swaggerUi
    .generateHTML(openApiSpec, { customSiteTitle: 'BD Diagnostic Center API' })
    .replace(/(href|src)="\.\//g, '$1="/api/docs-static/');
  app.get('/api/docs', (_req, res) => {
    res.type('html').send(docsHtml);
  });
  app.use('/api/docs-static', swaggerUi.serve, swaggerSetup);

  app.use('/api/auth', authRouter);
  app.use('/api', catalogRouter);
  app.use('/api/patients', patientsRouter);
  app.use('/api', appointmentsRouter);
  app.use('/api/lab-orders', labRouter);
  app.use('/api/invoices', billingRouter);
  app.use('/api', adminRouter);

  app.use((_req, res) => {
    res.status(404).json({ error: 'Route not found', code: 'NOT_FOUND' });
  });

  app.use(errorHandler);
  return app;
}
