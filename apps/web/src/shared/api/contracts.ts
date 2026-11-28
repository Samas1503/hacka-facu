import { z } from "zod";
import { Hash, IsoDate, Uuid } from "./common";

export const ContractApprovalView = z.object({
  companyId: Uuid,
  userId: Uuid.nullable(),
  approvedAt: IsoDate,
});
export type ContractApprovalView = z.infer<typeof ContractApprovalView>;

export const ContractVersionView = z.object({
  id: Uuid,
  version: z.number().int().positive(),
  sha256: Hash.nullable(),
  frozen: z.boolean(),
  aiModel: z.string().nullable(),
  promptVersion: z.string().nullable(),
  createdAt: IsoDate,
  approvals: z.array(ContractApprovalView),
  pendingCompanyIds: z.array(Uuid),
});
export type ContractVersionView = z.infer<typeof ContractVersionView>;

// GET /api/consortia/:id/contract
export const GetContractResponse = z.object({
  consortiumId: Uuid,
  contractHash: Hash.nullable(),
  contractDraftId: Uuid.nullable(),
  versions: z.array(ContractVersionView),
});
export type GetContractResponse = z.infer<typeof GetContractResponse>;

// POST /api/consortia/:id/contract/generate → ContractVersionView
export const GenerateContractResponse = ContractVersionView;
export type GenerateContractResponse = ContractVersionView;

// POST /api/consortia/:id/contract/approve
export const ApproveContractRequest = z.object({
  version: z.number().int().positive(),
});
export type ApproveContractRequest = z.infer<typeof ApproveContractRequest>;

export const ApproveContractResponse = z.object({
  version: z.number().int().positive(),
  frozen: z.boolean(),
  contractHash: Hash.nullable(),
  approvals: z.array(ContractApprovalView),
  pendingCompanyIds: z.array(Uuid),
});
export type ApproveContractResponse = z.infer<typeof ApproveContractResponse>;

export const ContractVersionParams = z.object({
  id: Uuid,
  version: z.coerce.number().int().positive(),
});
export type ContractVersionParams = z.infer<typeof ContractVersionParams>;

// POST /api/consortia/:id/voice-summary
export const VoiceSummaryResponse = z.object({
  url: z.string().min(1),
  fallback: z.boolean(),
});
export type VoiceSummaryResponse = z.infer<typeof VoiceSummaryResponse>;
