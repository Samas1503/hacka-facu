import "server-only";
import { z } from "zod";

// TenderRequirements vive en @/shared/domain (fuente única, la usa el front).
// Requisitos del pliego con las mismas unidades que `companies.capabilities`.
export { TenderRequirementsSchema } from "@/shared/domain";
export type { TenderRequirements } from "@/shared/domain";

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
