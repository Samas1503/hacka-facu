// Enums compartidos front/back. Fuente única en @consorcios/db/enums (docs/architecture/backend/base-de-datos.md §3).
export * from "@consorcios/db/enums";

import { z } from "zod";

/** Capacidades de una empresa para matcheo (clases.md §2 TenderService). */
export const CapabilitiesSchema = z.object({
  fleet: z
    .object({
      trucks: z.number().int().nonnegative(),
      machines: z.number().int().nonnegative(),
    })
    .optional(),
  certifications: z.array(z.string()).optional(),
  experienceYears: z.number().int().nonnegative().optional(),
  services: z.array(z.string()).optional(),
});

export type Capabilities = z.infer<typeof CapabilitiesSchema>;

/** Requisitos extraídos de un pliego (clases.md §2 TenderService). */
export const TenderRequirementsSchema = z.object({
  title: z.string(),
  miningCompany: z.string(),
  deadline: z.string().datetime({ offset: true }).nullable(),
  requiredLocalBps: z.number().int().min(0).max(10000).default(3000),
  minFleet: z.object({
    trucks: z.number().int().nonnegative(),
    machines: z.number().int().nonnegative(),
  }),
  requiredCertifications: z.array(z.string()),
  requiredExperienceYears: z.number().int().nonnegative(),
  requiredServices: z.array(z.string()),
  bidGuaranteePct: z.number().nonnegative().nullable(),
  estimatedAmountUsd: z.number().nonnegative().nullable(),
});

export type TenderRequirements = z.infer<typeof TenderRequirementsSchema>;
