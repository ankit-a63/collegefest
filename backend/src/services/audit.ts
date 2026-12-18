import { PoolConnection } from 'mysql2/promise';
import { pool } from '../config/db.js';

export interface AuditInput {
  userId?: number | null;
  actorRole?: string | null;
  action: string;
  entityType: string;
  entityId?: string | number | null;
  ipAddress?: string | null;
  metadata?: Record<string, unknown>;
}

export async function logAudit(
  input: AuditInput,
  conn?: PoolConnection
): Promise<void> {
  const executor = conn ?? pool;
  await executor.query(
    `INSERT INTO audit_logs (user_id, actor_role, action, entity_type, entity_id, ip_address, metadata_json)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      input.userId ?? null,
      input.actorRole ?? null,
      input.action,
      input.entityType,
      input.entityId != null ? String(input.entityId) : null,
      input.ipAddress ?? null,
      input.metadata ? JSON.stringify(input.metadata) : null
    ]
  );
}
