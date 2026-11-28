import { desc, eq } from "drizzle-orm";

import { reconciliationRuns } from "../schema";
import type { DbOrTx } from "./types";

export type ReconciliationRun = typeof reconciliationRuns.$inferSelect;
export type NewReconciliationRun = typeof reconciliationRuns.$inferInsert;

export function reconciliationRepo(db: DbOrTx) {
  return {
    async startRun(input: {
      scope: "all" | "consortium" | "company";
      entityId?: string | null;
    }) {
      const [row] = await db
        .insert(reconciliationRuns)
        .values({
          scope: input.scope,
          entityId: input.entityId ?? null,
        })
        .returning();
      return row;
    },

    async finishRun(
      id: string,
      result: {
        checked: number;
        mismatches: number;
        report?: unknown;
        finishedAt?: Date;
      },
    ) {
      const [row] = await db
        .update(reconciliationRuns)
        .set({
          checked: result.checked,
          mismatches: result.mismatches,
          report: result.report ?? null,
          finishedAt: result.finishedAt ?? new Date(),
        })
        .where(eq(reconciliationRuns.id, id))
        .returning();
      return row ?? null;
    },

    async findById(id: string) {
      const [row] = await db
        .select()
        .from(reconciliationRuns)
        .where(eq(reconciliationRuns.id, id))
        .limit(1);
      return row ?? null;
    },

    async listRecent(limit = 20) {
      return db
        .select()
        .from(reconciliationRuns)
        .orderBy(desc(reconciliationRuns.startedAt))
        .limit(limit);
    },
  };
}
