import { PoolClient } from 'pg';
import { AuthUser } from '../middleware/auth';
import { RequestMeta } from './request-meta';

export interface AuditInput {
  actor: Pick<AuthUser, 'id' | 'role'> | null;
  actorRole?: string;
  branchId?: string | null;
  entityType: string;
  entityId: string;
  action: string;
  reason?: string | null;
  before?: unknown;
  after?: unknown;
  meta?: RequestMeta | null;
}

export async function writeAudit(client: PoolClient, input: AuditInput): Promise<void> {
  await client.query(
    `INSERT INTO audit_logs
       (actor_id, actor_role, branch_id, entity_type, entity_id, action, reason,
        before_json, after_json, ip_hash, geo_country, geo_region, geo_city, user_agent)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)`,
    [
      input.actor?.id ?? null,
      input.actor?.role ?? input.actorRole ?? 'SYSTEM',
      input.branchId ?? null,
      input.entityType,
      input.entityId,
      input.action,
      input.reason ?? null,
      input.before !== undefined ? JSON.stringify(input.before) : null,
      input.after !== undefined ? JSON.stringify(input.after) : null,
      input.meta?.ipHash ?? null,
      input.meta?.geoCountry ?? null,
      input.meta?.geoRegion ?? null,
      input.meta?.geoCity ?? null,
      input.meta?.userAgent ?? null,
    ]
  );
}

export type NotificationChannel = 'IN_APP' | 'SMS_SIM' | 'EMAIL_SIM';

export interface NotifyInput {
  patientId: string;
  eventType: string;
  title: string;
  body: string;
  channels?: NotificationChannel[];
}

export async function queueNotification(client: PoolClient, input: NotifyInput): Promise<void> {
  const channels = input.channels ?? ['IN_APP', 'SMS_SIM'];
  for (const channel of channels) {
    await client.query(
      `INSERT INTO notification_outbox
         (patient_id, channel, event_type, title, body, status)
       VALUES ($1, $2, $3, $4, $5, 'QUEUED')`,
      [input.patientId, channel, input.eventType, input.title, input.body]
    );
  }
}
