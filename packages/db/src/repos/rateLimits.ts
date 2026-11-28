import { eq, lt, sql } from "drizzle-orm";

import { rateLimits } from "../schema";
import type { DbOrTx } from "./types";

export type RateLimit = typeof rateLimits.$inferSelect;

export type RateLimitHit = {
  allowed: boolean;
  retryAfterSec: number;
};

export function rateLimitsRepo(db: DbOrTx) {
  return {
    async get(key: string) {
      const [row] = await db.select().from(rateLimits).where(eq(rateLimits.key, key)).limit(1);
      return row ?? null;
    },

    /**
     * Hit atómico con ventana fija: INSERT ... ON CONFLICT DO UPDATE
     * (resetea count/window si la ventana venció).
     */
    async hit(key: string, limit: number, windowSec: number, now = new Date()): Promise<RateLimitHit> {
      const cutoff = new Date(now.getTime() - windowSec * 1000);
      const [row] = await db
        .insert(rateLimits)
        .values({ key, windowStart: now, count: 1 })
        .onConflictDoUpdate({
          target: rateLimits.key,
          set: {
            count: sql`CASE WHEN ${rateLimits.windowStart} <= ${cutoff} THEN 1 ELSE ${rateLimits.count} + 1 END`,
            windowStart: sql`CASE WHEN ${rateLimits.windowStart} <= ${cutoff} THEN ${now} ELSE ${rateLimits.windowStart} END`,
          },
        })
        .returning();

      const allowed = row.count <= limit;
      if (allowed) {
        return { allowed: true, retryAfterSec: 0 };
      }
      const windowEndMs = row.windowStart.getTime() + windowSec * 1000;
      const retryAfterSec = Math.max(1, Math.ceil((windowEndMs - now.getTime()) / 1000));
      return { allowed: false, retryAfterSec };
    },

    async incrementWindow(key: string, windowStart = new Date()) {
      const existing = await this.get(key);
      if (!existing) {
        const [row] = await db
          .insert(rateLimits)
          .values({ key, windowStart, count: 1 })
          .returning();
        return row;
      }
      const [row] = await db
        .update(rateLimits)
        .set({ count: existing.count + 1 })
        .where(eq(rateLimits.key, key))
        .returning();
      return row;
    },

    async reset(key: string, windowStart = new Date()) {
      const [row] = await db
        .insert(rateLimits)
        .values({ key, windowStart, count: 1 })
        .onConflictDoUpdate({
          target: rateLimits.key,
          set: { windowStart, count: 1 },
        })
        .returning();
      return row;
    },

    async deleteExpired(before: Date) {
      const deleted = await db
        .delete(rateLimits)
        .where(lt(rateLimits.windowStart, before))
        .returning({ key: rateLimits.key });
      return deleted.length;
    },
  };
}
