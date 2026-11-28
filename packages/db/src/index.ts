import { neon, Pool } from "@neondatabase/serverless";
import { drizzle, type NeonHttpDatabase } from "drizzle-orm/neon-http";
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

export { schema };
