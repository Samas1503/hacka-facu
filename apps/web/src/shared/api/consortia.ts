import { z } from "zod";
import { CONSORTIUM_STATUS } from "@/shared/domain";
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
});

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

// POST /api/consortia/:id/contract/generate
export const GenerateContractResponse = z.object({
  draftId: Uuid,
  version: z.number().int().positive(),
  sha256: Hash,
  contentMdPreview: z.string(),
  frozen: z.boolean(),
});
export type GenerateContractResponse = z.infer<typeof GenerateContractResponse>;

// POST /api/consortia/:id/contract/approve
export const ApproveContractRequest = z.object({
  version: z.number().int().positive(),
  companyId: Uuid,
});
export type ApproveContractRequest = z.infer<typeof ApproveContractRequest>;

export const ApproveContractResponse = z.object({
  draftId: Uuid,
  version: z.number().int().positive(),
  approvedBy: z.array(Uuid),
  fullyApproved: z.boolean(),
  frozen: z.boolean(),
});
export type ApproveContractResponse = z.infer<typeof ApproveContractResponse>;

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
