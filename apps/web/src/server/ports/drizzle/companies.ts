import "server-only";

import { companiesRepo, type Company, type DbOrTx } from "@hacka/db/repos";

import { AppError } from "@/server/errors";
import type {
  CompaniesStore,
  CompanyFilters,
  CompanyMemberRole,
  CompanyPage,
  CompanyPatch,
  CompanyRecord,
  NewCompany,
} from "@/server/ports/companies";
import type { Capabilities, CompanyStatus } from "@hacka/shared/domain";

function toRecord(row: Company): CompanyRecord {
  return {
    id: row.id,
    legalName: row.legalName,
    cuit: row.cuit,
    cuitCommitment: row.cuitCommitment ?? "",
    rubro: row.rubro ?? "",
    isLocalJujuy: row.isLocalJujuy,
    capabilities: row.capabilities as Capabilities,
    authorityWallet: row.authorityWallet,
    status: row.status as CompanyStatus,
    consentAt: row.consentAt,
    createdBy: row.createdBy ?? "",
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function isUniqueViolation(err: unknown): boolean {
  return (
    typeof err === "object" &&
    err !== null &&
    "code" in err &&
    (err as { code?: string }).code === "23505"
  );
}

/** Adaptador Drizzle del puerto CompaniesStore: filtros y paginación en SQL. */
export class DrizzleCompaniesStore implements CompaniesStore {
  private readonly repo;

  constructor(db: DbOrTx) {
    this.repo = companiesRepo(db);
  }

  async create(data: NewCompany): Promise<CompanyRecord> {
    try {
      const row = await this.repo.create({
        ...data,
        capabilities: data.capabilities,
      });
      return toRecord(row);
    } catch (err) {
      if (isUniqueViolation(err)) {
        throw new AppError("CONFLICT", "El CUIT ya está registrado");
      }
      throw err;
    }
  }

  async findById(id: string): Promise<CompanyRecord | null> {
    const row = await this.repo.findById(id);
    return row ? toRecord(row) : null;
  }

  async findByCuit(cuit: string): Promise<CompanyRecord | null> {
    const row = await this.repo.findByCuit(cuit);
    return row ? toRecord(row) : null;
  }

  async list(
    filters: CompanyFilters,
    opts?: { cursor?: string; limit?: number },
  ): Promise<CompanyPage> {
    let after: { createdAt: Date; id: string } | undefined;
    if (opts?.cursor) {
      const anchor = await this.repo.findById(opts.cursor);
      if (!anchor) {
        throw new AppError("VALIDATION", "Cursor inválido");
      }
      after = { createdAt: anchor.createdAt, id: anchor.id };
    }

    const limit = opts?.limit;
    const rows = await this.repo.list({
      status: filters.verified === true ? "VERIFIED" : undefined,
      notStatus: filters.verified === false ? "VERIFIED" : undefined,
      isLocalJujuy: filters.local,
      rubro: filters.rubro?.trim() || undefined,
      q: filters.q?.trim() || undefined,
      after,
      // +1 para saber si hay página siguiente sin COUNT.
      limit: limit === undefined ? undefined : limit + 1,
    });

    const hasMore = limit !== undefined && rows.length > limit;
    const page = hasMore ? rows.slice(0, limit) : rows;
    return {
      items: page.map(toRecord),
      nextCursor: hasMore ? page[page.length - 1].id : null,
    };
  }

  async update(id: string, patch: CompanyPatch): Promise<CompanyRecord | null> {
    const defined = Object.fromEntries(
      Object.entries(patch).filter(([, v]) => v !== undefined),
    );
    const row = await this.repo.update(id, defined);
    return row ? toRecord(row) : null;
  }

  async setStatus(
    id: string,
    status: CompanyStatus,
  ): Promise<CompanyRecord | null> {
    const row = await this.repo.setStatus(id, status);
    return row ? toRecord(row) : null;
  }

  async addMember(
    companyId: string,
    userId: string,
    role: CompanyMemberRole,
  ): Promise<void> {
    await this.repo.addMember(companyId, userId, role);
  }

  isMember(companyId: string, userId: string): Promise<boolean> {
    return this.repo.isMember(companyId, userId);
  }

  async listByUser(
    userId: string,
  ): Promise<Array<{ company: CompanyRecord; role: CompanyMemberRole }>> {
    const rows = await this.repo.listByUser(userId);
    return rows.map((r) => ({
      company: toRecord(r.company),
      role: r.membership.role as CompanyMemberRole,
    }));
  }
}
