import { z } from "zod";
import { TenderRequirementsSchema } from "@/shared/domain";
import { IsoDate, UsdcAmount, Uuid } from "./common";

// POST /api/tenders — URL o se sube PDF (multipart). Schema JSON para URL:
export const CreateTenderFromUrlRequest = z.object({
  url: z.string().url(),
});
export type CreateTenderFromUrlRequest = z.infer<
  typeof CreateTenderFromUrlRequest
>;

export const TenderSummary = z.object({
  id: Uuid,
  title: z.string(),
  miningCompany: z.string(),
  deadline: IsoDate,
  requiredLocalBps: z.number().int(),
  estimatedAmountUsd: z.number().nonnegative().optional(),
  createdAt: IsoDate,
});
export type TenderSummary = z.infer<typeof TenderSummary>;

export const TenderDetail = TenderSummary.extend({
  sourceUrl: z.string().url().nullable(),
  requirements: TenderRequirementsSchema,
  requiredLocalBps: z.number().int(),
});
export type TenderDetail = z.infer<typeof TenderDetail>;

export const CreateTenderResponse = TenderDetail;
export type CreateTenderResponse = z.infer<typeof CreateTenderResponse>;

// GET /api/tenders
export const ListTendersQuery = z.object({
  cursor: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
});
export type ListTendersQuery = z.infer<typeof ListTendersQuery>;

export const ListTendersResponse = z.object({
  items: z.array(TenderSummary),
  nextCursor: z.string().nullable(),
});
export type ListTendersResponse = z.infer<typeof ListTendersResponse>;

// GET /api/tenders/:id
export const TenderIdParams = z.object({
  id: Uuid,
});
export type TenderIdParams = z.infer<typeof TenderIdParams>;

export const GetTenderResponse = TenderDetail;
export type GetTenderResponse = z.infer<typeof GetTenderResponse>;

/** Helper: monto estimado del pliego demo (no USDC on-chain). */
export const TenderEstimatedUsdc = UsdcAmount;
