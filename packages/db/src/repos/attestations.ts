import { and, eq, lt } from "drizzle-orm";

import type { AttestationStatus } from "../enums";
import { attestations } from "../schema";
import type { DbOrTx } from "./types";

export type Attestation = typeof attestations.$inferSelect;
export type NewAttestation = typeof attestations.$inferInsert;

export function attestationsRepo(db: DbOrTx) {
  return {
    async create(input: NewAttestation) {
      const [row] = await db.insert(attestations).values(input).returning();
      return row;
    },

    async findById(id: string) {
      const [row] = await db.select().from(attestations).where(eq(attestations.id, id)).limit(1);
      return row ?? null;
    },

    async findActiveByCompany(companyId: string) {
      const [row] = await db
        .select()
        .from(attestations)
        .where(and(eq(attestations.companyId, companyId), eq(attestations.status, "ACTIVE")))
        .limit(1);
      return row ?? null;
    },

    async findByPda(pda: string) {
      const [row] = await db
        .select()
        .from(attestations)
        .where(eq(attestations.attestationPda, pda))
        .limit(1);
      return row ?? null;
    },

    async listByCompany(companyId: string) {
      return db.select().from(attestations).where(eq(attestations.companyId, companyId));
    },

    async updateStatus(id: string, status: AttestationStatus, revokedReason?: string | null) {
      const [row] = await db
        .update(attestations)
        .set({
          status,
          revokedReason: revokedReason ?? null,
          updatedAt: new Date(),
        })
        .where(eq(attestations.id, id))
        .returning();
      return row ?? null;
    },

    async supersedeActiveByCompany(companyId: string) {
      return db
        .update(attestations)
        .set({ status: "SUPERSEDED", updatedAt: new Date() })
        .where(and(eq(attestations.companyId, companyId), eq(attestations.status, "ACTIVE")))
        .returning();
    },

    async expireStale(now = new Date()) {
      return db
        .update(attestations)
        .set({ status: "EXPIRED", updatedAt: new Date() })
        .where(and(eq(attestations.status, "ACTIVE"), lt(attestations.expiresAt, now)))
        .returning();
    },
  };
}
