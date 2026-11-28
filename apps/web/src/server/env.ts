import "server-only";
import { z } from "zod";

// Variables completas en docs/specs/backend/seguridad.md §7.
// Las de integraciones son opcionales hasta que cada una esté conectada.
const schema = z.object({
  DATABASE_URL: z.string().url().optional(),
  DATABASE_URL_UNPOOLED: z.string().url().optional(),
  BLOB_READ_WRITE_TOKEN: z.string().optional(), // en Vercel se usa OIDC
  SOLANA_RPC_URL: z.string().url().default("https://api.devnet.solana.com"),
  SOLANA_RPC_URL_FALLBACK: z.string().url().optional(),
  SESSION_SECRET: z.string().min(32).optional(),
  DOC_ENCRYPTION_KEY: z.string().optional(),
  ATTESTER_SECRET_KEY: z.string().optional(),
  SIMULATED_APY_BPS: z.coerce.number().int().min(0).max(5000).default(500),
});

export const env = schema.parse(process.env);
