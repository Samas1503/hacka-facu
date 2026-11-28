import { and, asc, eq, gt, ilike, ne, or } from "drizzle-orm";

import type { CompanyStatus } from "../enums";
import { companies, companyMembers } from "../schema";
import type { CompanyCapabilities } from "../schema";
import type { DbOrTx } from "./types";

export type Company = typeof companies.$inferSelect;
export type NewCompany = typeof companies.$inferInsert;
export type CompanyMember = typeof companyMembers.$inferSelect;

export function companiesRepo(db: DbOrTx) {
  return {
    async create(input: NewCompany) {
      const [row] = await db.insert(companies).values(input).returning();
      return row;
    },

    async findById(id: string) {
      const [row] = await db.select().from(companies).where(eq(companies.id, id)).limit(1);
      return row ?? null;
    },

    async findByCuit(cuit: string) {
      const [row] = await db.select().from(companies).where(eq(companies.cuit, cuit)).limit(1);
      return row ?? null;
    },

    async findByAuthorityWallet(wallet: string) {
      const [row] = await db
        .select()
        .from(companies)
        .where(eq(companies.authorityWallet, wallet))
        .limit(1);
      return row ?? null;
    },

    async upsertByCuit(input: NewCompany) {
      const [row] = await db
        .insert(companies)
        .values(input)
        .onConflictDoUpdate({
          target: companies.cuit,
          set: {
            legalName: input.legalName,
            cuitCommitment: input.cuitCommitment,
            rubro: input.rubro,
            isLocalJujuy: input.isLocalJujuy,
            capabilities: input.capabilities ?? {},
            authorityWallet: input.authorityWallet,
            status: input.status,
            consentAt: input.consentAt,
            createdBy: input.createdBy,
            updatedAt: new Date(),
          },
        })
        .returning();
      return row;
    },

    async list(filters?: {
      status?: CompanyStatus;
      /** Solo empresas cuyo status difiere de este (p.ej. excluir VERIFIED). */
      notStatus?: CompanyStatus;
      isLocalJujuy?: boolean;
      rubro?: string;
      /** Substring case-insensitive sobre legal_name. */
      q?: string;
      /** Cursor de paginación keyset (created_at, id) ASC. */
      after?: { createdAt: Date; id: string };
      limit?: number;
    }) {
      const conditions = [];
      if (filters?.status) conditions.push(eq(companies.status, filters.status));
      if (filters?.notStatus) {
        conditions.push(ne(companies.status, filters.notStatus));
      }
      if (filters?.isLocalJujuy !== undefined) {
        conditions.push(eq(companies.isLocalJujuy, filters.isLocalJujuy));
      }
      if (filters?.rubro) conditions.push(eq(companies.rubro, filters.rubro));
      if (filters?.q) {
        conditions.push(ilike(companies.legalName, `%${filters.q}%`));
      }
      if (filters?.after) {
        const { createdAt, id } = filters.after;
        conditions.push(
          or(
            gt(companies.createdAt, createdAt),
            and(eq(companies.createdAt, createdAt), gt(companies.id, id)),
          ),
        );
      }
      let query = db
        .select()
        .from(companies)
        .orderBy(asc(companies.createdAt), asc(companies.id))
        .$dynamic();
      if (conditions.length > 0) {
        query = query.where(
          conditions.length === 1 ? conditions[0] : and(...conditions),
        );
      }
      if (filters?.limit !== undefined) {
        query = query.limit(filters.limit);
      }
      return query;
    },

    async update(
      id: string,
      patch: Partial<{
        legalName: string;
        rubro: string | null;
        isLocalJujuy: boolean;
        capabilities: CompanyCapabilities;
        authorityWallet: string | null;
        consentAt: Date | null;
        cuitCommitment: string | null;
      }>,
    ) {
      const [row] = await db
        .update(companies)
        .set({ ...patch, updatedAt: new Date() })
        .where(eq(companies.id, id))
        .returning();
      return row ?? null;
    },

    async setStatus(id: string, status: CompanyStatus) {
      const [row] = await db
        .update(companies)
        .set({ status, updatedAt: new Date() })
        .where(eq(companies.id, id))
        .returning();
      return row ?? null;
    },

    async addMember(companyId: string, userId: string, role: "owner" | "member" = "owner") {
      const [row] = await db
        .insert(companyMembers)
        .values({ companyId, userId, role })
        .onConflictDoUpdate({
          target: [companyMembers.companyId, companyMembers.userId],
          set: { role },
        })
        .returning();
      return row;
    },

    async removeMember(companyId: string, userId: string) {
      const deleted = await db
        .delete(companyMembers)
        .where(and(eq(companyMembers.companyId, companyId), eq(companyMembers.userId, userId)))
        .returning();
      return deleted.length > 0;
    },

    async listMembers(companyId: string) {
      return db.select().from(companyMembers).where(eq(companyMembers.companyId, companyId));
    },

    async listByUser(userId: string) {
      return db
        .select({ company: companies, membership: companyMembers })
        .from(companyMembers)
        .innerJoin(companies, eq(companies.id, companyMembers.companyId))
        .where(eq(companyMembers.userId, userId));
    },

    async isMember(companyId: string, userId: string) {
      const [row] = await db
        .select()
        .from(companyMembers)
        .where(and(eq(companyMembers.companyId, companyId), eq(companyMembers.userId, userId)))
        .limit(1);
      return Boolean(row);
    },
  };
}
