import { z } from "zod";
import { Uuid } from "./common";

// POST /api/tenders/:id/matches (arquitectura.md §3.6 · dashboard.md §2.12)
export const TenderMatchParams = z.object({ id: Uuid });
export type TenderMatchParams = z.infer<typeof TenderMatchParams>;

export const MatchChecklistItem = z.object({
  key: z.string(),
  /** Texto legible del requisito (ej. "Certificación: ISO 9001"). */
  requirement: z.string(),
  covered: z.boolean(),
  /** Empresas que aportan a ese requisito. */
  coveredBy: z.array(Uuid),
});
export type MatchChecklistItem = z.infer<typeof MatchChecklistItem>;

export const MatchProposalCompany = z.object({
  companyId: Uuid,
  legalName: z.string(),
  rubro: z.string(),
  isLocalJujuy: z.boolean(),
  verified: z.boolean(),
  shareBps: z.number().int().min(1).max(10000),
});

export const MatchProposalView = z.object({
  /** `fallback` → la UI muestra la etiqueta "sugerencia automática". */
  source: z.enum(["ai", "fallback"]),
  companies: z.array(MatchProposalCompany).min(2).max(8),
  companyIds: z.array(Uuid).min(2).max(8),
  suggestedBps: z.array(z.number().int()).min(2).max(8),
  localShareBps: z.number().int().min(0).max(10000),
  rationale: z.string(),
  checklist: z.array(MatchChecklistItem),
  coveredRequirements: z.array(z.string()),
  missingRequirements: z.array(z.string()),
});
export type MatchProposalView = z.infer<typeof MatchProposalView>;

export const MatchResponse = z.object({
  tenderId: Uuid,
  /** Empresas que pasaron el filtro duro. */
  candidatesCount: z.number().int().nonnegative(),
  requiredLocalBps: z.number().int().min(0).max(10000),
  proposals: z.array(MatchProposalView).max(3),
  /** Modelo usado (`fallback` si la IA no está configurada); null si no se consultó. */
  model: z.string().nullable(),
  promptVersion: z.string().nullable(),
});
export type MatchResponse = z.infer<typeof MatchResponse>;
