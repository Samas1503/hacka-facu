import type { PgDatabase } from "drizzle-orm/pg-core";

import type * as schema from "../schema";

/** Instancia Drizzle Postgres o transacción (Neon HTTP / Pool / PGlite). */
export type DbOrTx = PgDatabase<any, typeof schema>;
