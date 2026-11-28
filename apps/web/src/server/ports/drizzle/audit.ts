import "server-only";

import { auditRepo, type DbOrTx } from "@hacka/db/repos";

import type { AuditEvent, AuditLog } from "@/server/ports/audit";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Adaptador Drizzle del puerto AuditLog sobre la tabla audit_log. */
export class DrizzleAuditLog implements AuditLog {
  private readonly repo;

  constructor(db: DbOrTx) {
    this.repo = auditRepo(db);
  }

  async log(event: AuditEvent): Promise<void> {
    const { requestId, actorWallet, metadata, ...rest } = event;
    await this.repo.insert({
      actorUserId: rest.actorId ?? null,
      action: rest.action,
      entityType: rest.entityType ?? "auth",
      entityId: rest.entityId && UUID_RE.test(rest.entityId) ? rest.entityId : null,
      data: { actorWallet, requestId, ...metadata },
      ip: null,
    });
  }
}
