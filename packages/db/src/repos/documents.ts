import { and, eq, isNull } from "drizzle-orm";

import type { DocReview } from "../enums";
import { companyDocuments } from "../schema";
import type { DbOrTx } from "./types";

export type CompanyDocument = typeof companyDocuments.$inferSelect;
export type NewCompanyDocument = typeof companyDocuments.$inferInsert;

export function documentsRepo(db: DbOrTx) {
  return {
    async create(input: NewCompanyDocument) {
      const [row] = await db.insert(companyDocuments).values(input).returning();
      return row;
    },

    async findById(id: string) {
      const [row] = await db
        .select()
        .from(companyDocuments)
        .where(eq(companyDocuments.id, id))
        .limit(1);
      return row ?? null;
    },

    async listByCompany(companyId: string) {
      return db
        .select()
        .from(companyDocuments)
        .where(eq(companyDocuments.companyId, companyId));
    },

    async listActiveApprovedByCompany(companyId: string) {
      return db
        .select()
        .from(companyDocuments)
        .where(
          and(
            eq(companyDocuments.companyId, companyId),
            eq(companyDocuments.review, "APPROVED"),
            isNull(companyDocuments.deletedAt),
          ),
        );
    },

    async updateReview(
      id: string,
      patch: {
        review: DocReview;
        reviewedBy?: string | null;
        reviewedAt?: Date;
      },
    ) {
      const [row] = await db
        .update(companyDocuments)
        .set({
          review: patch.review,
          reviewedBy: patch.reviewedBy ?? null,
          reviewedAt: patch.reviewedAt ?? new Date(),
          updatedAt: new Date(),
        })
        .where(eq(companyDocuments.id, id))
        .returning();
      return row ?? null;
    },

    async softDelete(id: string, deletedAt = new Date()) {
      const [row] = await db
        .update(companyDocuments)
        .set({ deletedAt, updatedAt: new Date() })
        .where(eq(companyDocuments.id, id))
        .returning();
      return row ?? null;
    },
  };
}
