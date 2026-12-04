import "server-only";
import { z } from "zod";

// Variables completas en docs/specs/backend/seguridad.md §7.
// Las de integraciones son opcionales hasta que cada una esté conectada.
// Validación lazy: getServerEnv() parsea en el primer uso y cachea,
// así `next build` no falla sin secretos.
const serverEnvSchema = z
  .object({
    // Base de datos (Neon)
    DATABASE_URL: z.string().url(),
    DATABASE_URL_UNPOOLED: z.string().url().optional(),

    // Archivos (Vercel Blob privado)
    BLOB_STORE_ID: z.string().optional(),
    BLOB_READ_WRITE_TOKEN: z.string().optional(), // en Vercel se usa OIDC

    // Secretos de la app
    SESSION_SECRET: z.string().min(32).optional(),
    DOC_ENCRYPTION_KEY: z.string().optional(), // AES-256, 32 bytes en base64
    CUIT_PEPPER: z.string().optional(),

    // Attester (solo Devnet)
    ATTESTER_SECRET_KEY: z.string().optional(), // keypair base58
    ATTESTER_ADMIN_WALLETS: z.string().optional(), // CSV de wallets

    // Faucet USDC de prueba
    USDC_MINT_AUTHORITY_SECRET: z.string().optional(),

    // Cron
    CRON_SECRET: z.string().optional(),

    // Yield simulado (P1)
    SIMULATED_APY_BPS: z.coerce.number().int().min(0).max(5000).default(500),

    // IA (OpenCode Go). Sin AI_MODEL se usa deepseek-v4.1-flash.
    AI_MODEL: z.string().optional(),
    OPENCODE_API_KEY: z.string().optional(),

    // Sponsors
    FIRECRAWL_API_KEY: z.string().optional(),
    ELEVENLABS_API_KEY: z.string().optional(),
    ELEVENLABS_VOICE_ID: z.string().optional(),

    // Adaptador blockchain: FakeChain sigue siendo el default seguro.
    CHAIN_ADAPTER: z.enum(["fake", "solana"]).default("fake"),
    SOLANA_PROGRAM_ID: z
      .string()
      .min(32)
      .default("4sVjyH5prxD77mueyixQ2kq2puHZ5MW7edBR4n19E4dZ"),

    // Solana RPC
    SOLANA_RPC_URL: z.string().url().default("https://api.devnet.solana.com"),
    SOLANA_RPC_URL_FALLBACK: z.string().url().optional(),
    SOLANA_CLUSTER: z.enum(["devnet", "mainnet-beta", "localnet"]).default("devnet"),

    // Burner keypairs de la demo: solo tienen sentido en Devnet
    NEXT_PUBLIC_DEMO_WALLETS: z.string().optional(),
  })
  .refine(
    (env) => env.CHAIN_ADAPTER !== "solana" || Boolean(env.ATTESTER_SECRET_KEY),
    {
      message: "ATTESTER_SECRET_KEY es requerida cuando CHAIN_ADAPTER=solana",
      path: ["ATTESTER_SECRET_KEY"],
    },
  )
  .refine(
    (env) =>
      !env.NEXT_PUBLIC_DEMO_WALLETS || env.SOLANA_CLUSTER === "devnet",
    {
      message:
        "NEXT_PUBLIC_DEMO_WALLETS solo se permite con SOLANA_CLUSTER=devnet",
    },
  );

export type ServerEnv = z.infer<typeof serverEnvSchema>;

let cached: ServerEnv | undefined;

export function getServerEnv(): ServerEnv {
  if (!cached) {
    cached = serverEnvSchema.parse(process.env);
  }
  return cached;
}
