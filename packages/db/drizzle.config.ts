import { defineConfig } from "drizzle-kit";

// Migraciones con la URL sin pooler (ver docs/architecture/backend/base-de-datos.md §1).
export default defineConfig({
  schema: "./src/schema.ts",
  out: "./migrations",
  dialect: "postgresql",
  dbCredentials: { url: process.env.DATABASE_URL_UNPOOLED ?? "" },
});
