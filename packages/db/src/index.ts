import { neon, Pool } from "@neondatabase/serverless";
import { drizzle, type NeonHttpDatabase } from "drizzle-orm/neon-http";
import type { NeonDatabase } from "drizzle-orm/neon-serverless";
import type { PgDatabase } from "drizzle-orm/pg-core";

import * as schema from "./schema";

export function createDb(url = process.env.DATABASE_URL) {
  if (!url) throw new Error("DATABASE_URL no está definida");
  return drizzle(neon(url), { schema });
}

let db: NeonHttpDatabase<typeof schema> | undefined;

// Singleton lazy: la URL se lee en el primer uso (ver getServerEnv en apps/web).
export function getDb(): NeonHttpDatabase<typeof schema> {
  if (!db) {
    db = createDb();
  }
  return db;
}

let pool: Pool | undefined;

// Pool WebSocket para transacciones interactivas (neon-serverless).
// Usa la URL sin pooler si está disponible.
export function getPool(): Pool {
  if (!pool) {
    const url = process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL;
    if (!url) {
      throw new Error("DATABASE_URL_UNPOOLED o DATABASE_URL no están definidas");
    }
    pool = new Pool({ connectionString: url });
  }
  return pool;
}

/** Cliente Drizzle tipado (Neon HTTP, Neon Pool/tx o PGlite). */
export type DbClient =
  | NeonHttpDatabase<typeof schema>
  | NeonDatabase<typeof schema>
  | PgDatabase<any, typeof schema>;

export { schema };
export * as enums from "./enums";
export * as repos from "./repos";
