import { eq } from "drizzle-orm";

import { txLog } from "../schema";
import type { DbOrTx } from "./types";

export type TxLogEntry = typeof txLog.$inferSelect;
export type NewTxLogEntry = typeof txLog.$inferInsert;

export function txLogRepo(db: DbOrTx) {
  return {
    async findBySignature(signature: string) {
      const [row] = await db.select().from(txLog).where(eq(txLog.signature, signature)).limit(1);
      return row ?? null;
    },

    async insert(input: NewTxLogEntry) {
      const [row] = await db.insert(txLog).values(input).returning();
      return row;
    },

    async upsert(input: NewTxLogEntry) {
      const [row] = await db
        .insert(txLog)
        .values(input)
        .onConflictDoUpdate({
          target: txLog.signature,
          set: {
            kind: input.kind,
            entityType: input.entityType,
            entityId: input.entityId,
            actorUserId: input.actorUserId,
            slot: input.slot,
            status: input.status,
            event: input.event,
            verifiedAt: input.verifiedAt ?? new Date(),
          },
        })
        .returning();
      return row;
    },

    async listByEntity(entityId: string) {
      return db.select().from(txLog).where(eq(txLog.entityId, entityId));
    },
  };
}
