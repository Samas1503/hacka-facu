import { z } from "zod";
import {
  ATTESTATION_STATUS,
  COMPANY_STATUS,
  CapabilitiesSchema,
} from "@/shared/domain";
import { Address, Hash, IsoDate, MaskedCuit, Uuid } from "./common";

// POST /api/companies
export const CreateCompanyRequest = z.object({
  legalName: z.string().min(1).max(200),
  cuit: z.string().regex(/^\d{11}$/, "CUIT: 11 dígitos"),
  rubro: z.string().min(1),
  isLocalJujuy: z.boolean(),
  authorityWallet: Address,
  capabilities: CapabilitiesSchema.optional(),
  consentAt: IsoDate,
});
export type CreateCompanyRequest = z.infer<typeof CreateCompanyRequest>;

export const CompanyAttestationSummary = z.object({
  status: z.enum(ATTESTATION_STATUS),
  expiresAt: IsoDate.nullable(),
  isLocal: z.boolean(),
  attestationPda: Address.nullable(),
});

export const CompanyPublicProfile = z.object({
  id: Uuid,
  legalName: z.string(),
  cuitMasked: MaskedCuit,
  /** CUIT completo (solo dígitos): presente solo para miembros o attester. */
  cuit: z.string().regex(/^\d{11}$/).optional(),
  rubro: z.string(),
  isLocalJujuy: z.boolean(),
  status: z.enum(COMPANY_STATUS),
  authorityWallet: Address.nullable(),
  capabilities: CapabilitiesSchema.optional(),
  attestation: CompanyAttestationSummary.nullable(),
});
export type CompanyPublicProfile = z.infer<typeof CompanyPublicProfile>;

export const CreateCompanyResponse = CompanyPublicProfile;
export type CreateCompanyResponse = z.infer<typeof CreateCompanyResponse>;

// GET /api/companies
export const ListCompaniesQuery = z.object({
  verified: z
    .enum(["true", "false"])
    .optional()
    .transform((v) => (v === undefined ? undefined : v === "true")),
  local: z
    .enum(["true", "false"])
    .optional()
    .transform((v) => (v === undefined ? undefined : v === "true")),
  rubro: z.string().optional(),
  q: z.string().optional(),
  cursor: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
});
export type ListCompaniesQuery = z.infer<typeof ListCompaniesQuery>;

export const ListCompaniesResponse = z.object({
  items: z.array(CompanyPublicProfile),
  nextCursor: z.string().nullable(),
});
export type ListCompaniesResponse = z.infer<typeof ListCompaniesResponse>;

// GET /api/companies/:id
export const CompanyIdParams = z.object({
  id: Uuid,
});
export type CompanyIdParams = z.infer<typeof CompanyIdParams>;

export const GetCompanyResponse = CompanyPublicProfile.extend({
  rootHash: Hash.nullable(),
});
export type GetCompanyResponse = z.infer<typeof GetCompanyResponse>;

// PATCH /api/companies/:id — solo miembros. CUIT y estado no son editables
// (`strict`: cualquier otra clave → 400).
export const UpdateCompanyRequest = z
  .object({
    legalName: z.string().min(1).max(200).optional(),
    rubro: z.string().min(1).optional(),
    isLocalJujuy: z.boolean().optional(),
    authorityWallet: Address.optional(),
    capabilities: CapabilitiesSchema.optional(),
  })
  .strict()
  .refine((v) => Object.keys(v).length > 0, {
    message: "Se requiere al menos un campo",
  });
export type UpdateCompanyRequest = z.infer<typeof UpdateCompanyRequest>;

export const UpdateCompanyResponse = CompanyPublicProfile;
export type UpdateCompanyResponse = z.infer<typeof UpdateCompanyResponse>;
