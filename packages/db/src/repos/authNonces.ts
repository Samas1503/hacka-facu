import { eq, lt } from "drizzle-orm";

import { authNonces } from "../schema";
import type { DbOrTx } from "./types";

export type AuthNonce = typeof authNonces.$inferSelect;
export type NewAuthNonce = typeof authNonces.$inferInsert;

export function authNoncesRepo(db: DbOrTx) {
  return {
    async create(input: { nonce: string; wallet: string; expiresAt: Date }) {
      const [row] = await db.insert(authNonces).values(input).returning();
      return row;
    },

    async findByNonce(nonce: string) {
      const [row] = await db.select().from(authNonces).where(eq(authNonces.nonce, nonce)).limit(1);
      return row ?? null;
    },

    async markUsed(nonce: string, usedAt = new Date()) {
      const [row] = await db
        .update(authNonces)
        .set({ usedAt })
        .where(eq(authNonces.nonce, nonce))
        .returning();
      return row ?? null;
    },

    async deleteExpired(before = new Date()) {
      const deleted = await db
        .delete(authNonces)
        .where(lt(authNonces.expiresAt, before))
        .returning({ nonce: authNonces.nonce });
      return deleted.length;
    },
  };
}
