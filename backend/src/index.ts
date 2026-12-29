import { createApp } from './app';
import { getEnv } from './config/env';
import { closePool } from './db/pool';

const env = getEnv();
const app = createApp();

const server = app.listen(env.PORT, () => {
  console.log(`Haspatal Tech API listening on port ${env.PORT}`);
});

async function shutdown(signal: string): Promise<void> {
  console.log(`Received ${signal}, shutting down...`);
  server.close(async () => {
    await closePool();
    process.exit(0);
  });
}

process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));
