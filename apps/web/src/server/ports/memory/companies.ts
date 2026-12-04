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
import type { CompanyStatus } from "@hacka/shared/domain";

/** Implementación en memoria (tests y dev sin BD). TODO(#6): adaptador Drizzle. */
export class InMemoryCompaniesStore implements CompaniesStore {
  private readonly companies = new Map<string, CompanyRecord>();
  /** companyId → (userId → role) */
  private readonly members = new Map<string, Map<string, CompanyMemberRole>>();

  async create(data: NewCompany): Promise<CompanyRecord> {
    if ([...this.companies.values()].some((c) => c.cuit === data.cuit)) {
      throw new Error("unique violation: companies.cuit");
    }
    const now = new Date();
    const record: CompanyRecord = {
      ...data,
      capabilities: structuredClone(data.capabilities),
      id: crypto.randomUUID(),
      createdAt: now,
      updatedAt: now,
    };
    this.companies.set(record.id, record);
    return clone(record);
  }

  async findById(id: string): Promise<CompanyRecord | null> {
    const c = this.companies.get(id);
    return c ? clone(c) : null;
  }

  async findByCuit(cuit: string): Promise<CompanyRecord | null> {
    const c = [...this.companies.values()].find((x) => x.cuit === cuit);
    return c ? clone(c) : null;
  }

  async list(
    filters: CompanyFilters,
    opts?: { cursor?: string; limit?: number },
  ): Promise<CompanyPage> {
    const q = filters.q?.trim().toLowerCase();
    const rubro = filters.rubro?.trim().toLowerCase();
    const all = [...this.companies.values()]
      .filter((c) =>
        filters.verified === undefined
          ? true
          : (c.status === "VERIFIED") === filters.verified,
      )
      .filter((c) =>
        filters.local === undefined ? true : c.isLocalJujuy === filters.local,
      )
      .filter((c) => (rubro ? c.rubro.toLowerCase() === rubro : true))
      .filter((c) => (q ? c.legalName.toLowerCase().includes(q) : true))
      .sort(
        (a, b) =>
          a.createdAt.getTime() - b.createdAt.getTime() ||
          (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
      );

    let start = 0;
    if (opts?.cursor) {
      const idx = all.findIndex((c) => c.id === opts.cursor);
      if (idx === -1) {
        throw new AppError("VALIDATION", "Cursor inválido");
      }
      start = idx + 1;
    }
    const limit = opts?.limit;
    const page =
      limit === undefined ? all.slice(start) : all.slice(start, start + limit);
    const hasMore = limit !== undefined && start + limit < all.length;
    return {
      items: page.map(clone),
      nextCursor:
        hasMore && page.length > 0 ? page[page.length - 1].id : null,
    };
  }

  async update(id: string, patch: CompanyPatch): Promise<CompanyRecord | null> {
    const c = this.companies.get(id);
    if (!c) return null;
    const defined = Object.fromEntries(
      Object.entries(patch).filter(([, v]) => v !== undefined),
    ) as CompanyPatch;
    const next: CompanyRecord = { ...c, ...defined, updatedAt: new Date() };
    this.companies.set(id, next);
    return clone(next);
  }

  async setStatus(
    id: string,
    status: CompanyStatus,
  ): Promise<CompanyRecord | null> {
    const c = this.companies.get(id);
    if (!c) return null;
    const next: CompanyRecord = { ...c, status, updatedAt: new Date() };
    this.companies.set(id, next);
    return clone(next);
  }

  async addMember(
    companyId: string,
    userId: string,
    role: CompanyMemberRole,
  ): Promise<void> {
    let m = this.members.get(companyId);
    if (!m) {
      m = new Map();
      this.members.set(companyId, m);
    }
    m.set(userId, role);
  }

  async isMember(companyId: string, userId: string): Promise<boolean> {
    return this.members.get(companyId)?.has(userId) ?? false;
  }

  async listByUser(
    userId: string,
  ): Promise<Array<{ company: CompanyRecord; role: CompanyMemberRole }>> {
    const out: Array<{ company: CompanyRecord; role: CompanyMemberRole }> = [];
    for (const [companyId, m] of this.members) {
      const role = m.get(userId);
      const company = this.companies.get(companyId);
      if (role && company) out.push({ company: clone(company), role });
    }
    return out;
  }
}

function clone(c: CompanyRecord): CompanyRecord {
  return structuredClone(c);
}
