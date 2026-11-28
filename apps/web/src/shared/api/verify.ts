import { z } from "zod";
import { CONSORTIUM_STATUS } from "@/shared/domain";
import { Address, Hash, IsoDate, UsdcAmount, MaskedCuit } from "./common";

// GET /api/verify/:pda — datos públicos del QR (sin sensibles)
export const VerifyPdaParams = z.object({
  pda: Address,
});
export type VerifyPdaParams = z.infer<typeof VerifyPdaParams>;

export const VerifyMemberPublic = z.object({
  wallet: Address,
  shareBps: z.number().int(),
  isLocalJujuy: z.boolean(),
  cuitMasked: MaskedCuit.nullable(),
  legalName: z.string().nullable(),
  signed: z.boolean(),
  deposited: UsdcAmount,
});

export const VerifyResponse = z.object({
  consortiumPda: Address,
  status: z.enum(CONSORTIUM_STATUS),
  fundTotal: UsdcAmount,
  localShareBps: z.number().int(),
  contractHash: Hash.nullable(),
  deadlineAt: IsoDate.nullable(),
  members: z.array(VerifyMemberPublic),
  chainVerified: z.boolean(),
  lastReconciledAt: IsoDate.nullable(),
  mismatches: z.number().int().nonnegative(),
});
export type VerifyResponse = z.infer<typeof VerifyResponse>;
