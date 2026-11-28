import { eq } from "drizzle-orm";

import { auditLog } from "../schema";
import type { DbOrTx } from "./types";

export type AuditEntry = typeof auditLog.$inferSelect;
export type NewAuditEntry = typeof auditLog.$inferInsert;

export function auditRepo(db: DbOrTx) {
  return {
    async insert(input: NewAuditEntry) {
      const [row] = await db.insert(auditLog).values(input).returning();
      return row;
    },

    async listByEntity(entityId: string) {
      return db.select().from(auditLog).where(eq(auditLog.entityId, entityId));
    },

    async listByActor(actorUserId: string) {
      return db.select().from(auditLog).where(eq(auditLog.actorUserId, actorUserId));
    },
  };
}
