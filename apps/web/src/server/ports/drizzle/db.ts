import "server-only";
import { getDb } from "@hacka/db";

export const getAppDb = getDb;

/** true en dev/prod con BD configurada; false en tests (Vitest usa NODE_ENV=test). */
export function dbBacked(): boolean {
  return Boolean(process.env.DATABASE_URL) && process.env.NODE_ENV !== "test";
}
