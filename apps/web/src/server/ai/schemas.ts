import "server-only";
import { z } from "zod";

// TenderRequirements vive en @hacka/shared/domain (fuente única, la usa el front).
// Requisitos del pliego con las mismas unidades que `companies.capabilities`.
export { TenderRequirementsSchema } from "@hacka/shared/domain";
export type { TenderRequirements } from "@hacka/shared/domain";

// Campos del contrato que redacta la IA. Las cláusulas legales son fijas
// (ver templates/ute-1464.md); la IA solo completa estos valores.
export const ContractFill = z.object({
  objeto: z.string().min(1).max(2000),
  plazoMeses: z.number().int().min(1).max(600),
  domicilioEspecial: z.string().min(1).max(300),
  resumenObligaciones: z
    .array(
      z.object({
        companyName: z.string().min(1).max(200),
        obligaciones: z.array(z.string().min(1).max(500)).min(1).max(20),
      }),
    )
    .min(1)
    .max(20),
});
export type ContractFill = z.infer<typeof ContractFill>;

// Propuesta de consorcio que arma la IA en el matcheo (arquitectura.md §3.6).
// El schema es permisivo en tamaños: las reglas de negocio (2–8 socios,
// Σbps = 10000, cupo local) se validan por código en MatchingService y las
// propuestas que no cumplen se descartan individualmente.
export const MatchProposal = z.object({
  companyIds: z.array(z.string().min(1).max(100)).max(20),
  suggestedBps: z.array(z.number().int()).max(20),
  rationale: z.string().max(2000),
  coveredRequirements: z.array(z.string().max(300)).max(50),
  missingRequirements: z.array(z.string().max(300)).max(50),
});
export type MatchProposal = z.infer<typeof MatchProposal>;

/** Máximo de propuestas por pedido. */
export const MAX_MATCH_PROPOSALS = 3;

// Output.object necesita un objeto raíz: la lista va envuelta en `proposals`.
export const MatchProposals = z.object({
  proposals: z.array(MatchProposal).max(MAX_MATCH_PROPOSALS),
});
export type MatchProposals = z.infer<typeof MatchProposals>;
