import { z } from "zod";

// Variables públicas (NEXT_PUBLIC_*) — docs/architecture/backend/seguridad.md §7.
// Seguras de usar en cliente y servidor; las valida el bundle en build/dev.
const publicEnvSchema = z.object({
  NEXT_PUBLIC_SOLANA_RPC_URL: z
    .string()
    .url()
    .default("https://api.devnet.solana.com"),
  NEXT_PUBLIC_PROGRAM_ID: z.string().optional(),
  NEXT_PUBLIC_USDC_MINT: z.string().optional(),
  NEXT_PUBLIC_APP_URL: z.string().url().default("http://localhost:3000"),
  NEXT_PUBLIC_DEMO_MODE: z.stringbool().default(false),
  // Keypairs burner de la demo: expuestas a propósito, solo Devnet.
  NEXT_PUBLIC_DEMO_WALLETS: z.string().optional(),
  // Mocks de la API para el front mientras el backend no está.
  NEXT_PUBLIC_USE_MOCKS: z.stringbool().default(false),
});

export type PublicEnv = z.infer<typeof publicEnvSchema>;

let cached: PublicEnv | undefined;

export function getPublicEnv(): PublicEnv {
  if (!cached) {
    cached = publicEnvSchema.parse({
      NEXT_PUBLIC_SOLANA_RPC_URL: process.env.NEXT_PUBLIC_SOLANA_RPC_URL,
      NEXT_PUBLIC_PROGRAM_ID: process.env.NEXT_PUBLIC_PROGRAM_ID,
      NEXT_PUBLIC_USDC_MINT: process.env.NEXT_PUBLIC_USDC_MINT,
      NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL,
      NEXT_PUBLIC_DEMO_MODE: process.env.NEXT_PUBLIC_DEMO_MODE,
      NEXT_PUBLIC_DEMO_WALLETS: process.env.NEXT_PUBLIC_DEMO_WALLETS,
      NEXT_PUBLIC_USE_MOCKS: process.env.NEXT_PUBLIC_USE_MOCKS,
    });
  }
  return cached;
}
