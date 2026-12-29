import { EventEmitter } from 'node:events';
import { Request, Response } from 'express';
import { getPublicQueueSnapshot } from '../lib/queue';

// shortcut: single-process in-memory pub/sub; move to Postgres LISTEN/NOTIFY or Redis Pub/Sub when scaling horizontally.
const bus = new EventEmitter();
bus.setMaxListeners(200);

function writeEvent(res: Response, event: string, data: unknown): void {
  res.write(`event: ${event}\n`);
  res.write(`data: ${JSON.stringify(data)}\n\n`);
}

function initSseHeaders(res: Response): void {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();
}

export function emitQueueUpdate(branchId: string): void {
  bus.emit(`queue:${branchId}`, { branchId, at: new Date().toISOString() });
  bus.emit('queue:all', { branchId, at: new Date().toISOString() });
}

export function emitPatientEvent(
  patientId: string,
  event: string,
  payload: Record<string, unknown>
): void {
  bus.emit(`patient:${patientId}`, { event, payload, at: new Date().toISOString() });
}

export async function handlePublicQueueStream(req: Request, res: Response): Promise<void> {
  const branchId = typeof req.query.branchId === 'string' && req.query.branchId ? req.query.branchId : undefined;
  const date = typeof req.query.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query.date)
    ? req.query.date
    : undefined;

  initSseHeaders(res);

  const sendSnapshot = async () => {
    try {
      const snapshot = await getPublicQueueSnapshot(branchId, date);
      writeEvent(res, 'queue', { updatedAt: new Date().toISOString(), doctors: snapshot });
    } catch {
      writeEvent(res, 'error', { message: 'Failed to refresh queue' });
    }
  };

  await sendSnapshot();

  const channel = branchId ? `queue:${branchId}` : 'queue:all';
  const onUpdate = () => {
    void sendSnapshot();
  };
  bus.on(channel, onUpdate);

  const heartbeat = setInterval(() => {
    res.write(': heartbeat\n\n');
  }, 25_000);

  req.on('close', () => {
    clearInterval(heartbeat);
    bus.off(channel, onUpdate);
  });
}

export function handlePatientStream(req: Request, res: Response): void {
  const patientId = req.user?.patientId;
  if (!patientId) {
    res.status(403).json({ error: 'Only patient accounts can subscribe to this stream' });
    return;
  }

  initSseHeaders(res);
  writeEvent(res, 'connected', { ok: true, at: new Date().toISOString() });

  const channel = `patient:${patientId}`;
  const onEvent = (data: { event: string; payload: Record<string, unknown>; at: string }) => {
    writeEvent(res, data.event, { ...data.payload, at: data.at });
  };
  bus.on(channel, onEvent);

  const heartbeat = setInterval(() => {
    res.write(': heartbeat\n\n');
  }, 25_000);

  req.on('close', () => {
    clearInterval(heartbeat);
    bus.off(channel, onEvent);
  });
}
