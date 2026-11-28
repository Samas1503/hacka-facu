import { z } from "zod";
import { COMPANY_STATUS } from "@/shared/domain";
import { Address, Hash, IsoDate, MaskedCuit, Uuid } from "./common";

// GET /api/attester/queue
export const AttesterQueueItem = z.object({
  companyId: Uuid,
  legalName: z.string(),
  cuitMasked: MaskedCuit,
  rubro: z.string(),
  isLocalJujuy: z.boolean(),
  status: z.enum(COMPANY_STATUS),
  documentsPending: z.number().int().nonnegative(),
  submittedAt: IsoDate,
});

export const AttesterQueueResponse = z.object({
  items: z.array(AttesterQueueItem),
});
export type AttesterQueueResponse = z.infer<typeof AttesterQueueResponse>;

export const AttesterCompanyParams = z.object({
  id: Uuid,
});
export type AttesterCompanyParams = z.infer<typeof AttesterCompanyParams>;

// POST /api/attester/companies/:id/approve
export const ApproveCompanyResponse = z.object({
  companyId: Uuid,
  status: z.literal("VERIFIED"),
  attestationPda: Address,
  rootHash: Hash,
  expiresAt: IsoDate,
  txSignature: z.string().min(1),
});
export type ApproveCompanyResponse = z.infer<typeof ApproveCompanyResponse>;

// POST /api/attester/companies/:id/revoke
export const RevokeCompanyRequest = z.object({
  reason: z.string().min(1).max(500),
});
export type RevokeCompanyRequest = z.infer<typeof RevokeCompanyRequest>;

export const RevokeCompanyResponse = z.object({
  companyId: Uuid,
  status: z.literal("REVOKED"),
  txSignature: z.string().min(1),
});
export type RevokeCompanyResponse = z.infer<typeof RevokeCompanyResponse>;
