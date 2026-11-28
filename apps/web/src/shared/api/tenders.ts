import { z } from "zod";
import { TenderRequirementsSchema } from "@/shared/domain";
import { IsoDate, UsdcAmount, Uuid } from "./common";

/** Tamaño máximo del PDF del pliego (límite de body de Vercel Functions). */
export const MAX_TENDER_PDF_BYTES = 4 * 1024 * 1024;

// POST /api/tenders — JSON `{ url }` (Firecrawl) o multipart con `file` (PDF).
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
  deadline: IsoDate.nullable(),
  requiredLocalBps: z.number().int(),
  estimatedAmountUsd: z.number().nonnegative().nullable(),
  /** Modelo que extrajo los requisitos (`fallback` = pliego demo cacheado). */
  aiModel: z.string().nullable(),
  /** true si la IA no estuvo disponible y se usó el fallback determinístico. */
  aiFallback: z.boolean(),
  createdAt: IsoDate,
  updatedAt: IsoDate,
});
export type TenderSummary = z.infer<typeof TenderSummary>;

export const TenderDetail = TenderSummary.extend({
  sourceUrl: z.string().url().nullable(),
  /** true si se subió el PDF del pliego (guardado en Blob privado). */
  hasPdf: z.boolean(),
  requirements: TenderRequirementsSchema,
});
export type TenderDetail = z.infer<typeof TenderDetail>;

export const CreateTenderResponse = TenderDetail;
export type CreateTenderResponse = z.infer<typeof CreateTenderResponse>;

// GET /api/tenders
export const ListTendersQuery = z.object({
  /** Búsqueda por título o comitente (case-insensitive). */
  q: z.string().trim().min(1).max(200).optional(),
  cursor: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
});
export type ListTendersQuery = z.infer<typeof ListTendersQuery>;

export const ListTendersResponse = z.object({
  items: z.array(TenderSummary),
  nextCursor: z.string().nullable(),
});
export type ListTendersResponse = z.infer<typeof ListTendersResponse>;

// GET/PATCH /api/tenders/:id
export const TenderIdParams = z.object({
  id: Uuid,
});
export type TenderIdParams = z.infer<typeof TenderIdParams>;

export const GetTenderResponse = TenderDetail;
export type GetTenderResponse = z.infer<typeof GetTenderResponse>;

// PATCH /api/tenders/:id — el usuario corrige los requisitos extraídos por la IA.
// Parcial y sin defaults (no resetear requiredLocalBps); el resultado mergeado
// se revalida contra TenderRequirementsSchema completo.
export const UpdateTenderRequest = TenderRequirementsSchema.extend({
  requiredLocalBps: z.number().int().min(0).max(10000),
})
  .partial()
  .strict()
  .refine((v) => Object.keys(v).length > 0, {
    message: "Se requiere al menos un campo",
  });
export type UpdateTenderRequest = z.infer<typeof UpdateTenderRequest>;

export const UpdateTenderResponse = TenderDetail;
export type UpdateTenderResponse = z.infer<typeof UpdateTenderResponse>;

/** Helper: monto estimado del pliego demo (no USDC on-chain). */
export const TenderEstimatedUsdc = UsdcAmount;
