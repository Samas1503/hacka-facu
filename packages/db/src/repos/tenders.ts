import { eq } from "drizzle-orm";

import { tenders } from "../schema";
import type { TenderRequirements } from "../schema";
import type { DbOrTx } from "./types";

export type Tender = typeof tenders.$inferSelect;
export type NewTender = typeof tenders.$inferInsert;

export function tendersRepo(db: DbOrTx) {
  return {
    async create(input: NewTender) {
      const [row] = await db.insert(tenders).values(input).returning();
      return row;
    },

    async findById(id: string) {
      const [row] = await db.select().from(tenders).where(eq(tenders.id, id)).limit(1);
      return row ?? null;
    },

    async findByTitle(title: string) {
      const [row] = await db.select().from(tenders).where(eq(tenders.title, title)).limit(1);
      return row ?? null;
    },

    async upsertByTitle(input: NewTender) {
      const existing = await this.findByTitle(input.title);
      if (existing) {
        const [row] = await db
          .update(tenders)
          .set({
            miningCompany: input.miningCompany,
            sourceUrl: input.sourceUrl,
            pdfBlobPath: input.pdfBlobPath,
            rawTextBlobPath: input.rawTextBlobPath,
            requirements: input.requirements ?? {},
            deadline: input.deadline,
            requiredLocalBps: input.requiredLocalBps,
            aiModel: input.aiModel,
            createdBy: input.createdBy,
            updatedAt: new Date(),
          })
          .where(eq(tenders.id, existing.id))
          .returning();
        return row;
      }
      return this.create(input);
    },

    async list() {
      return db.select().from(tenders);
    },

    async update(
      id: string,
      patch: Partial<{
        title: string;
        miningCompany: string | null;
        sourceUrl: string | null;
        pdfBlobPath: string | null;
        rawTextBlobPath: string | null;
        requirements: TenderRequirements;
        deadline: Date | null;
        requiredLocalBps: number;
        aiModel: string | null;
      }>,
    ) {
      const [row] = await db
        .update(tenders)
        .set({ ...patch, updatedAt: new Date() })
        .where(eq(tenders.id, id))
        .returning();
      return row ?? null;
    },
  };
}
