import { z } from "zod";
import { Address, UsdcAmount } from "./common";

// POST /api/devnet/faucet
export const FaucetRequest = z.object({
  wallet: Address,
});
export type FaucetRequest = z.infer<typeof FaucetRequest>;

export const FaucetResponse = z.object({
  wallet: Address,
  solSignature: z.string().min(1),
  usdcSignature: z.string().min(1),
  solAmount: z.string(), // "1" SOL
  usdcAmount: UsdcAmount, // "100000000000" = 100_000 USDC
});
export type FaucetResponse = z.infer<typeof FaucetResponse>;
