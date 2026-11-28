import { z } from "zod";
import { CONSORTIUM_STATUS, TX_KIND } from "@/shared/domain";
import { Address, Hash, IsoDate, UsdcAmount, Uuid } from "./common";

export const ConsortiumMemberInput = z.object({
  companyId: Uuid,
  shareBps: z.number().int().min(1).max(10000),
  fundAmount: UsdcAmount,
});

const ExpensePayeeInput = z.object({
  wallet: Address,
  label: z.string().min(1).max(100),
});

// POST /api/consortia
export const CreateConsortiumRequest = z.object({
  name: z.string().min(1).max(200),
  tenderId: Uuid,
  members: z.array(ConsortiumMemberInput).min(2).max(8),
  representativeCompanyId: Uuid,
  deadlineAt: IsoDate,
  bidGuaranteePolicy: z.string().optional(),
  reserveBps: z.number().int().min(0).max(3000).optional(),
  expensePayees: z.array(ExpensePayeeInput).max(4).optional(),
});
export type CreateConsortiumRequest = z.infer<typeof CreateConsortiumRequest>;

export const ConsortiumMemberView = z.object({
  companyId: Uuid,
  legalName: z.string(),
  memberWallet: Address,
  shareBps: z.number().int(),
  fundAmount: UsdcAmount,
  position: z.number().int().nonnegative(),
  isLocalJujuy: z.boolean(),
  deposited: UsdcAmount,
  signedAt: IsoDate.nullable(),
  /** Firma de la tx `sign_and_fund` del socio (null si todavía no firmó). */
  signTx: z.string().nullable(),
  /** Firma de la tx que le devolvió el aporte (refund/release/withdraw). */
  refundTx: z.string().nullable(),
});

/** Entrada del tx_log confirmada contra la cadena (base-de-datos.md §4). */
export const ConsortiumTxView = z.object({
  signature: z.string().min(1),
  kind: z.enum(TX_KIND),
  status: z.enum(["CONFIRMED", "FAILED", "MISMATCH"]),
  verifiedAt: IsoDate,
});
export type ConsortiumTxView = z.infer<typeof ConsortiumTxView>;

export const ExpensePayeeView = z.object({
  wallet: Address,
  label: z.string(),
});
export type ExpensePayeeView = z.infer<typeof ExpensePayeeView>;

export const ConsortiumSummary = z.object({
  id: Uuid,
  name: z.string(),
  tenderId: Uuid,
  status: z.enum(CONSORTIUM_STATUS),
  representativeCompanyId: Uuid,
  deadlineAt: IsoDate,
  fundTotal: UsdcAmount,
  localShareBps: z.number().int(),
  consortiumPda: Address.nullable(),
  createdAt: IsoDate,
});
export type ConsortiumSummary = z.infer<typeof ConsortiumSummary>;

export const ConsortiumDetail = ConsortiumSummary.extend({
  members: z.array(ConsortiumMemberView),
  contractHash: Hash.nullable(),
  tenderRefHash: Hash.nullable(),
  bidGuaranteePolicy: z.string().nullable(),
  lastReconciledAt: IsoDate.nullable(),
  /** Vault token account del Fondo Común (PDA), null hasta el create on-chain. */
  fundVault: Address.nullable(),
  /** Vault de la reserva para gastos comunes; null si reserveBps = 0 o no creado. */
  reserveVault: Address.nullable(),
  reserveBps: z.number().int().min(0).max(3000),
  expensePayees: z.array(ExpensePayeeView),
  /** Firma de la tx create_consortium (null en DRAFT). */
  createTx: z.string().nullable(),
  /** Firma de la tx set_outcome (null hasta que el representante la informa). */
  outcomeTx: z.string().nullable(),
  /** Txs confirmadas contra la cadena para este consorcio (tx_log). */
  txs: z.array(ConsortiumTxView),
});
export type ConsortiumDetail = z.infer<typeof ConsortiumDetail>;

export const CreateConsortiumResponse = ConsortiumDetail;
export type CreateConsortiumResponse = z.infer<typeof CreateConsortiumResponse>;

// GET /api/consortia
export const ListConsortiaQuery = z.object({
  cursor: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
});
export type ListConsortiaQuery = z.infer<typeof ListConsortiaQuery>;

export const ListConsortiaResponse = z.object({
  items: z.array(ConsortiumSummary),
  nextCursor: z.string().nullable(),
});
export type ListConsortiaResponse = z.infer<typeof ListConsortiaResponse>;

// GET|PATCH /api/consortia/:id
export const ConsortiumIdParams = z.object({
  id: Uuid,
});
export type ConsortiumIdParams = z.infer<typeof ConsortiumIdParams>;

export const GetConsortiumResponse = ConsortiumDetail;
export type GetConsortiumResponse = z.infer<typeof GetConsortiumResponse>;

// PATCH /api/consortia/:id
export const UpdateConsortiumRequest = z.object({
  name: z.string().min(1).max(200).optional(),
  members: z.array(ConsortiumMemberInput).min(2).max(8).optional(),
  representativeCompanyId: Uuid.optional(),
  deadlineAt: IsoDate.optional(),
  bidGuaranteePolicy: z.string().nullable().optional(),
  reserveBps: z.number().int().min(0).max(3000).optional(),
  expensePayees: z.array(ExpensePayeeInput).max(4).optional(),
});
export type UpdateConsortiumRequest = z.infer<typeof UpdateConsortiumRequest>;

export const UpdateConsortiumResponse = ConsortiumDetail;
export type UpdateConsortiumResponse = z.infer<typeof UpdateConsortiumResponse>;

// GET /api/consortia/:id/compatibility
export const CompatibilityResponse = z.object({
  consortiumId: Uuid,
  localShareBps: z.number().int(),
  requiredLocalBps: z.number().int(),
  localOk: z.boolean(),
  coveredRequirements: z.array(z.string()),
  missingRequirements: z.array(z.string()),
  attestationsOk: z.boolean(),
  members: z.array(
    z.object({
      companyId: Uuid,
      legalName: z.string(),
      isLocalJujuy: z.boolean(),
      attestationActive: z.boolean(),
      attestationExpiresAt: IsoDate.nullable(),
    }),
  ),
});
export type CompatibilityResponse = z.infer<typeof CompatibilityResponse>;

// Contrato Art. 1464: schemas en ./contracts.ts (generate/approve/get/voice).

// POST /api/consortia/:id/tx/:action
export const TxActionParams = z.object({
  id: Uuid,
  action: z.enum([
    "create",
    "sign-fund",
    "withdraw",
    "refund",
    "outcome",
    "release",
    "expense",
  ]),
});
export type TxActionParams = z.infer<typeof TxActionParams>;

export const PrepareTxRequest = z
  .object({
    awarded: z.boolean().optional(), // para outcome
  })
  .optional();
export type PrepareTxRequest = z.infer<typeof PrepareTxRequest>;

export const PrepareTxResponse = z.object({
  unsignedTx: z.object({
    base64: z.string().min(1),
    version: z.union([z.literal(0), z.literal(1)]),
    blockhash: z.string().min(1),
    lastValidBlockHeight: z.number().int().positive(),
  }),
  kind: z.string(),
  entityId: Uuid,
});
export type PrepareTxResponse = z.infer<typeof PrepareTxResponse>;
