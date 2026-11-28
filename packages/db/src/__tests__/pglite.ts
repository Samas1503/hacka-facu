import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

import * as schema from "../schema";

const migrationsFolder = resolve(
  fileURLToPath(new URL("../../migrations", import.meta.url)),
);

export async function createTestDb() {
  const client = new PGlite();
  const db = drizzle(client, { schema });
  await migrate(db, { migrationsFolder });
  return { client, db };
}
