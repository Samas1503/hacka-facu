import { and, eq } from "drizzle-orm";

import type { ConsortiumStatus } from "../enums";
import {
  consortia,
  consortiumMembers,
  contractApprovals,
  contractDrafts,
  voiceSummaries,
} from "../schema";
import type { DbOrTx } from "./types";

export type Consortium = typeof consortia.$inferSelect;
export type NewConsortium = typeof consortia.$inferInsert;
export type ConsortiumMember = typeof consortiumMembers.$inferSelect;
export type NewConsortiumMember = typeof consortiumMembers.$inferInsert;
export type ContractDraft = typeof contractDrafts.$inferSelect;
export type NewContractDraft = typeof contractDrafts.$inferInsert;
export type ContractApproval = typeof contractApprovals.$inferSelect;

export function consortiaRepo(db: DbOrTx) {
  return {
    async create(input: NewConsortium) {
      const [row] = await db.insert(consortia).values(input).returning();
      return row;
    },

    async findById(id: string) {
      const [row] = await db.select().from(consortia).where(eq(consortia.id, id)).limit(1);
      return row ?? null;
    },

    async findByPda(pda: string) {
      const [row] = await db
        .select()
        .from(consortia)
        .where(eq(consortia.consortiumPda, pda))
        .limit(1);
      return row ?? null;
    },

    async list() {
      return db.select().from(consortia);
    },

    async listByCompany(companyId: string) {
      return db
        .select({ consortium: consortia, membership: consortiumMembers })
        .from(consortiumMembers)
        .innerJoin(consortia, eq(consortia.id, consortiumMembers.consortiumId))
        .where(eq(consortiumMembers.companyId, companyId));
    },

    async update(id: string, patch: Partial<NewConsortium>) {
      const { id: _id, ...rest } = patch as NewConsortium & { id?: string };
      void _id;
      const [row] = await db
        .update(consortia)
        .set({ ...rest, updatedAt: new Date() })
        .where(eq(consortia.id, id))
        .returning();
      return row ?? null;
    },

    async setStatus(id: string, status: ConsortiumStatus) {
      const [row] = await db
        .update(consortia)
        .set({ status, updatedAt: new Date() })
        .where(eq(consortia.id, id))
        .returning();
      return row ?? null;
    },

    async replaceMembers(consortiumId: string, members: NewConsortiumMember[]) {
      await db.delete(consortiumMembers).where(eq(consortiumMembers.consortiumId, consortiumId));
      if (members.length === 0) return [];
      return db
        .insert(consortiumMembers)
        .values(members.map((m) => ({ ...m, consortiumId })))
        .returning();
    },

    async listMembers(consortiumId: string) {
      return db
        .select()
        .from(consortiumMembers)
        .where(eq(consortiumMembers.consortiumId, consortiumId));
    },

    async updateMember(
      consortiumId: string,
      companyId: string,
      patch: Partial<Omit<NewConsortiumMember, "consortiumId" | "companyId">>,
    ) {
      const [row] = await db
        .update(consortiumMembers)
        .set({ ...patch, updatedAt: new Date() })
        .where(
          and(
            eq(consortiumMembers.consortiumId, consortiumId),
            eq(consortiumMembers.companyId, companyId),
          ),
        )
        .returning();
      return row ?? null;
    },

    async createDraft(input: NewContractDraft) {
      const [row] = await db.insert(contractDrafts).values(input).returning();
      return row;
    },

    async findDraftById(id: string) {
      const [row] = await db
        .select()
        .from(contractDrafts)
        .where(eq(contractDrafts.id, id))
        .limit(1);
      return row ?? null;
    },

    async findDraftByVersion(consortiumId: string, version: number) {
      const [row] = await db
        .select()
        .from(contractDrafts)
        .where(
          and(eq(contractDrafts.consortiumId, consortiumId), eq(contractDrafts.version, version)),
        )
        .limit(1);
      return row ?? null;
    },

    async listDrafts(consortiumId: string) {
      return db
        .select()
        .from(contractDrafts)
        .where(eq(contractDrafts.consortiumId, consortiumId));
    },

    async freezeDraft(id: string) {
      const [row] = await db
        .update(contractDrafts)
        .set({ frozen: true })
        .where(eq(contractDrafts.id, id))
        .returning();
      return row ?? null;
    },

    async approveDraft(draftId: string, companyId: string, userId?: string | null) {
      const [row] = await db
        .insert(contractApprovals)
        .values({ draftId, companyId, userId: userId ?? null })
        .onConflictDoUpdate({
          target: [contractApprovals.draftId, contractApprovals.companyId],
          set: { userId: userId ?? null, approvedAt: new Date() },
        })
        .returning();
      return row;
    },

    async listApprovals(draftId: string) {
      return db.select().from(contractApprovals).where(eq(contractApprovals.draftId, draftId));
    },

    async clearApprovals(draftId: string) {
      await db.delete(contractApprovals).where(eq(contractApprovals.draftId, draftId));
    },

    async upsertVoiceSummary(consortiumId: string, contractHash: string, blobPath: string) {
      const [row] = await db
        .insert(voiceSummaries)
        .values({ consortiumId, contractHash, blobPath })
        .onConflictDoUpdate({
          target: [voiceSummaries.consortiumId, voiceSummaries.contractHash],
          set: { blobPath },
        })
        .returning();
      return row;
    },

    async findVoiceSummary(consortiumId: string, contractHash: string) {
      const [row] = await db
        .select()
        .from(voiceSummaries)
        .where(
          and(
            eq(voiceSummaries.consortiumId, consortiumId),
            eq(voiceSummaries.contractHash, contractHash),
          ),
        )
        .limit(1);
      return row ?? null;
    },
  };
}
