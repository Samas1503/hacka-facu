import "server-only";

import { AppError } from "@/server/errors";
import type {
  CompaniesStore,
  CompanyFilters,
  CompanyPatch,
  CompanyRecord,
} from "@/server/ports/companies";
import type { CompanyPublicProfile } from "@/shared/api/companies";
import { isValidCuit, maskCuit, normalizeCuit } from "@/shared/cuit";
import type { Capabilities, UserRole } from "@/shared/domain";
import { cuitCommitment } from "@/shared/hashing";

/** Quién hace el pedido (compatible con `Session`). */
export interface Actor {
  userId: string;
  role: UserRole;
}

export interface CreateCompanyInput {
  legalName: string;
  cuit: string;
  rubro: string;
  isLocalJujuy: boolean;
  authorityWallet: string;
  capabilities?: Capabilities;
  /** ISO-8601; consentimiento Ley 25.326 (seguridad.md §4). */
  consentAt?: string;
}

export interface ListCompaniesInput extends CompanyFilters {
  cursor?: string;
  limit?: number;
}

const DEFAULT_LIMIT = 50;
const IMMUTABLE_FIELDS = ["cuit", "cuitCommitment", "status"] as const;

/** Empresas: alta, directorio y perfil público (clases.md §2 CompanyService). */
export class CompanyService {
  constructor(
    private readonly store: CompaniesStore,
    /** CUIT_PEPPER; lazy para no exigir el secreto si no se crean empresas. */
    private readonly pepper: () => string | undefined,
  ) {}

  async create(
    userId: string,
    input: CreateCompanyInput,
  ): Promise<CompanyPublicProfile> {
    if (!isValidCuit(input.cuit)) {
      throw new AppError("VALIDATION", "CUIT inválido", 400, {
        issues: [{ path: ["cuit"], message: "Dígito verificador incorrecto" }],
      });
    }
    const cuit = normalizeCuit(input.cuit);

    if (await this.store.findByCuit(cuit)) {
      throw new AppError("CONFLICT", "El CUIT ya está registrado");
    }

    const pepper = this.pepper();
    if (!pepper) {
      throw new AppError("INTERNAL", "CUIT_PEPPER no configurado");
    }

    const company = await this.store.create({
      legalName: input.legalName.trim(),
      cuit,
      cuitCommitment: await cuitCommitment(pepper, cuit),
      rubro: input.rubro.trim(),
      isLocalJujuy: input.isLocalJujuy,
      capabilities: input.capabilities ?? {},
      authorityWallet: input.authorityWallet,
      status: "PENDING_VERIFICATION",
      consentAt: input.consentAt ? new Date(input.consentAt) : null,
      createdBy: userId,
    });
    await this.store.addMember(company.id, userId, "owner");

    return toPublicProfile(company, true);
  }

  /** Directorio. El CUIT siempre va enmascarado en el listado. */
  async list(
    input: ListCompaniesInput,
  ): Promise<{ items: CompanyPublicProfile[]; nextCursor: string | null }> {
    const { cursor, limit = DEFAULT_LIMIT, ...filters } = input;
    const all = await this.store.list(filters);

    let start = 0;
    if (cursor) {
      const idx = all.findIndex((c) => c.id === cursor);
      if (idx === -1) {
        throw new AppError("VALIDATION", "Cursor inválido");
      }
      start = idx + 1;
    }
    const page = all.slice(start, start + limit);
    const hasMore = start + limit < all.length;
    return {
      items: page.map((c) => toPublicProfile(c, false)),
      nextCursor: hasMore && page.length > 0 ? page[page.length - 1].id : null,
    };
  }

  /** Perfil público; CUIT completo solo para miembros o attester. */
  async getPublicProfile(
    id: string,
    viewer: Actor | null,
  ): Promise<CompanyPublicProfile> {
    const company = await this.requireCompany(id);
    return toPublicProfile(company, await this.canSeeCuit(id, viewer));
  }

  /** Solo miembros. No permite cambiar CUIT ni estado. */
  async update(
    id: string,
    patch: CompanyPatch,
    actor: Actor,
  ): Promise<CompanyPublicProfile> {
    await this.requireCompany(id);
    await this.assertMember(id, actor);

    const forbidden = IMMUTABLE_FIELDS.filter((k) => k in patch);
    if (forbidden.length > 0) {
      throw new AppError("VALIDATION", "Campos no editables", 400, {
        fields: forbidden,
      });
    }

    const clean: CompanyPatch = {
      legalName: patch.legalName?.trim(),
      rubro: patch.rubro?.trim(),
      isLocalJujuy: patch.isLocalJujuy,
      authorityWallet: patch.authorityWallet,
      capabilities: patch.capabilities,
    };
    const updated = await this.store.update(id, clean);
    if (!updated) {
      throw new AppError("NOT_FOUND", "Empresa no encontrada");
    }
    return toPublicProfile(updated, true);
  }

  async isMember(companyId: string, userId: string): Promise<boolean> {
    return this.store.isMember(companyId, userId);
  }

  async assertMember(companyId: string, actor: Actor): Promise<void> {
    if (!(await this.store.isMember(companyId, actor.userId))) {
      throw new AppError("FORBIDDEN", "No sos miembro de la empresa");
    }
  }

  private async canSeeCuit(
    companyId: string,
    viewer: Actor | null,
  ): Promise<boolean> {
    if (!viewer) return false;
    if (viewer.role === "attester") return true;
    return this.store.isMember(companyId, viewer.userId);
  }

  private async requireCompany(id: string): Promise<CompanyRecord> {
    const company = await this.store.findById(id);
    if (!company) {
      throw new AppError("NOT_FOUND", "Empresa no encontrada");
    }
    return company;
  }
}

export function toPublicProfile(
  c: CompanyRecord,
  revealCuit: boolean,
): CompanyPublicProfile {
  const profile: CompanyPublicProfile = {
    id: c.id,
    legalName: c.legalName,
    cuitMasked: maskCuit(c.cuit),
    rubro: c.rubro,
    isLocalJujuy: c.isLocalJujuy,
    status: c.status,
    authorityWallet: c.authorityWallet,
    capabilities: c.capabilities,
    // El detalle (GET /api/companies/:id) la completa con AttestationService.summary.
    // TODO(#16): incluirla también en el directorio (list).
    attestation: null,
  };
  if (revealCuit) profile.cuit = c.cuit;
  return profile;
}
