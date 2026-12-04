import { z } from "zod";
import { Address, UsdcAmount } from "./common";

// POST /api/devnet/faucet — body vacío: se usa la wallet de la sesión.
export const FaucetRequest = z.object({}).strict();
export type FaucetRequest = z.infer<typeof FaucetRequest>;

export const FaucetSolResult = z.object({
  status: z.enum(["ok", "error"]),
  signature: z.string().min(1).nullable(),
  /** En lamports ("1000000000" = 1 SOL). */
  amount: z.string().regex(/^[0-9]+$/),
  error: z.string().optional(),
});

export const FaucetUsdcResult = z.object({
  /** `not_configured`: faltan NEXT_PUBLIC_USDC_MINT / USDC_MINT_AUTHORITY_SECRET. */
  status: z.enum(["ok", "not_configured", "error"]),
  signature: z.string().min(1).nullable(),
  amount: UsdcAmount, // "100000000000" = 100.000 USDC
  error: z.string().optional(),
});

export const FaucetResponse = z.object({
  wallet: Address,
  sol: FaucetSolResult,
  usdc: FaucetUsdcResult,
});
export type FaucetResponse = z.infer<typeof FaucetResponse>;
