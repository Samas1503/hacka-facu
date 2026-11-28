import { z } from "zod";
import { CONSORTIUM_STATUS } from "@/shared/domain";
import { Address, Hash, IsoDate, UsdcAmount, MaskedCuit } from "./common";
import { ConsortiumTxView } from "./consortia";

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
  /** Nombre de la UTE (dato público del certificado). */
  name: z.string(),
  /** Título del pliego al que se presenta; null si el pliego se borró. */
  tenderTitle: z.string().nullable(),
  status: z.enum(CONSORTIUM_STATUS),
  fundTotal: UsdcAmount,
  localShareBps: z.number().int(),
  contractHash: Hash.nullable(),
  deadlineAt: IsoDate.nullable(),
  /** Vault token account del Fondo Común (PDA), null antes del create. */
  fundVault: Address.nullable(),
  /** N.º de póliza de la Garantía de Oferta informado por la UTE (no custodiado). */
  bidGuaranteePolicy: z.string().nullable(),
  members: z.array(VerifyMemberPublic),
  /** Txs confirmadas on-chain (firmas públicas en cualquier explorador). */
  txs: z.array(ConsortiumTxView),
  chainVerified: z.boolean(),
  lastReconciledAt: IsoDate.nullable(),
  mismatches: z.number().int().nonnegative(),
});
export type VerifyResponse = z.infer<typeof VerifyResponse>;
