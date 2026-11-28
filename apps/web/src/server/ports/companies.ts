import type { Capabilities, CompanyStatus } from "@/shared/domain";

// Puerto de persistencia de empresas (base-de-datos.md §4: companies, company_members).
// TODO(#6): adaptador Drizzle sobre @hacka/db/repos.

export type CompanyMemberRole = "owner" | "member";

export interface CompanyRecord {
  id: string;
  legalName: string;
  /** Solo dígitos (11). Nunca se expone completo a no miembros. */
  cuit: string;
  cuitCommitment: string;
  rubro: string;
  isLocalJujuy: boolean;
  capabilities: Capabilities;
  authorityWallet: string | null;
  status: CompanyStatus;
  consentAt: Date | null;
  createdBy: string;
  createdAt: Date;
  updatedAt: Date;
}

export type NewCompany = Omit<CompanyRecord, "id" | "createdAt" | "updatedAt">;

/** Campos editables por los miembros (ni CUIT ni estado). */
export type CompanyPatch = Partial<
  Pick<
    CompanyRecord,
    "legalName" | "rubro" | "isLocalJujuy" | "authorityWallet" | "capabilities"
  >
>;

export interface CompanyFilters {
  /** true → solo VERIFIED; false → todas menos VERIFIED. */
  verified?: boolean;
  local?: boolean;
  rubro?: string;
  /** Búsqueda por razón social (case-insensitive). */
  q?: string;
}

export interface CompaniesStore {
  create(data: NewCompany): Promise<CompanyRecord>;
  findById(id: string): Promise<CompanyRecord | null>;
  findByCuit(cuit: string): Promise<CompanyRecord | null>;
  /** Ordenado por createdAt ASC, id ASC (orden estable para paginar). */
  list(filters: CompanyFilters): Promise<CompanyRecord[]>;
  update(id: string, patch: CompanyPatch): Promise<CompanyRecord | null>;
  setStatus(id: string, status: CompanyStatus): Promise<CompanyRecord | null>;
  addMember(
    companyId: string,
    userId: string,
    role: CompanyMemberRole,
  ): Promise<void>;
  isMember(companyId: string, userId: string): Promise<boolean>;
  listByUser(
    userId: string,
  ): Promise<Array<{ company: CompanyRecord; role: CompanyMemberRole }>>;
}
