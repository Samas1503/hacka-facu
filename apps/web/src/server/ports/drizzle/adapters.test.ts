import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { createTestDb } from "@hacka/db/testing";

import { DrizzleCompaniesStore } from "@/server/ports/drizzle/companies";
import { DrizzleDocumentsStore } from "@/server/ports/drizzle/documents";
import { DrizzleNoncesStore } from "@/server/ports/drizzle/nonces";
import { DrizzleRateLimiter } from "@/server/ports/drizzle/rate-limit";
import { DrizzleUsersStore } from "@/server/ports/drizzle/users";
import { CompanyService } from "@/server/services/company.service";
import type { NewDocument } from "@/server/ports/documents";

type TestDb = Awaited<ReturnType<typeof createTestDb>>;

describe("adaptadores Drizzle (PGlite)", () => {
  let client: TestDb["client"];
  let db: TestDb["db"];
  let users: DrizzleUsersStore;
  let nonces: DrizzleNoncesStore;
  let rateLimiter: DrizzleRateLimiter;
  let companies: DrizzleCompaniesStore;
  let documents: DrizzleDocumentsStore;

  const wallet = (n: number) =>
    `WTstWallet${String(n).padStart(34, "0")}`.slice(0, 44);
  const newDoc = (
    companyId: string,
    uploadedBy: string,
    patch: Partial<NewDocument> = {},
  ): NewDocument => ({
    companyId,
    docType: "AFIP_LIBRE_DEUDA",
    blobPath: `docs/${companyId}/x.bin`,
    iv: "aXY=",
    authTag: "dGFn",
    fileSha256: "a".repeat(64),
    salt: "b".repeat(32),
    saltedHash: "c".repeat(64),
    sizeBytes: 10,
    issuedAt: "2026-01-01",
    expiresAt: "2027-01-01",
    consentAt: new Date(),
    uploadedBy,
    ...patch,
  });

  beforeAll(async () => {
    ({ client, db } = await createTestDb());
    users = new DrizzleUsersStore(db);
    nonces = new DrizzleNoncesStore(db);
    rateLimiter = new DrizzleRateLimiter(db);
    companies = new DrizzleCompaniesStore(db);
    documents = new DrizzleDocumentsStore(db);
  }, 60_000);

  afterAll(async () => {
    await client?.close();
  });

  it("nonces: create + consume atómico (vencido, usado, otra wallet)", async () => {
    const future = new Date(Date.now() + 60_000);
    const past = new Date(Date.now() - 60_000);

    await nonces.create({ nonce: "n-ok", wallet: "w1", expiresAt: future });
    await nonces.create({ nonce: "n-exp", wallet: "w1", expiresAt: past });

    // Otra wallet no consume.
    expect(await nonces.consume("n-ok", "w2", new Date())).toBe(false);
    // Vencido no consume.
    expect(await nonces.consume("n-exp", "w1", new Date())).toBe(false);
    // Válido consume una sola vez.
    expect(await nonces.consume("n-ok", "w1", new Date())).toBe(true);
    expect(await nonces.consume("n-ok", "w1", new Date())).toBe(false);
    // Inexistente.
    expect(await nonces.consume("n-nada", "w1", new Date())).toBe(false);
  });

  it("rate limit: ventana fija, retryAfter y reset de ventana", async () => {
    const key = "auth:ip-test";
    const r1 = await rateLimiter.hit(key, 2, 60);
    const r2 = await rateLimiter.hit(key, 2, 60);
    const r3 = await rateLimiter.hit(key, 2, 60);
    expect(r1.allowed).toBe(true);
    expect(r2.allowed).toBe(true);
    expect(r3.allowed).toBe(false);
    expect(r3.retryAfterSec).toBeGreaterThan(0);
    expect(r3.retryAfterSec).toBeLessThanOrEqual(60);

    // Otra clave no comparte contador.
    expect((await rateLimiter.hit("auth:ip-otra", 2, 60)).allowed).toBe(true);
  });

  it("users: upsertByWallet idempotente", async () => {
    const u1 = await users.upsertByWallet({ wallet: wallet(1), role: "user" });
    const u2 = await users.upsertByWallet({ wallet: wallet(1), role: "user" });
    expect(u2.id).toBe(u1.id);
    expect(await users.findByWallet(wallet(1))).not.toBeNull();
  });

  it("companies: unique CUIT → CONFLICT en service, filtros, listByUser, paginación", async () => {
    const owner = await users.upsertByWallet({ wallet: wallet(2), role: "user" });
    const other = await users.upsertByWallet({ wallet: wallet(3), role: "user" });
    const service = new CompanyService(companies, () => "pepper-test");

    const base = {
      rubro: "Servicios",
      isLocalJujuy: true,
      authorityWallet: owner.wallet,
      consentAt: new Date().toISOString(),
    };
    const c1 = await service.create(owner.id, {
      ...base,
      legalName: "Minera Alfa SA",
      cuit: "20123456786",
    });
    const c2 = await service.create(owner.id, {
      ...base,
      legalName: "Transporte Beta SRL",
      cuit: "30712345671",
      isLocalJujuy: false,
      rubro: "Logística",
    });

    // unique CUIT → 409 a través del service.
    await expect(
      service.create(other.id, { ...base, legalName: "Dup", cuit: "20123456786" }),
    ).rejects.toMatchObject({ code: "CONFLICT" });

    // Filtros.
    const verified = await companies.list({ verified: true });
    expect(verified.items).toHaveLength(0);
    const local = await companies.list({ local: true });
    expect(local.items.map((c) => c.id)).toEqual([c1.id]);
    const byRubro = await companies.list({ rubro: "Logística" });
    expect(byRubro.items.map((c) => c.id)).toEqual([c2.id]);
    const byQ = await companies.list({ q: "minera" });
    expect(byQ.items.map((c) => c.id)).toEqual([c1.id]);

    // Paginación estable.
    const p1 = await companies.list({}, { limit: 1 });
    expect(p1.items).toHaveLength(1);
    expect(p1.nextCursor).not.toBeNull();
    const p2 = await companies.list({}, { cursor: p1.nextCursor!, limit: 10 });
    expect(p2.items.map((c) => c.id)).not.toContain(p1.items[0].id);
    await expect(
      companies.list({}, { cursor: crypto.randomUUID() }),
    ).rejects.toMatchObject({ code: "VALIDATION" });

    // Membresía y listByUser.
    expect(await companies.isMember(c1.id, owner.id)).toBe(true);
    expect(await companies.isMember(c1.id, other.id)).toBe(false);
    const mine = await companies.listByUser(owner.id);
    expect(mine.map((m) => m.company.id).sort()).toEqual(
      [c1.id, c2.id].sort(),
    );
    expect(mine.every((m) => m.role === "owner")).toBe(true);
  });

  it("documents: create, list, active-approved y softDelete", async () => {
    const owner = await users.upsertByWallet({ wallet: wallet(4), role: "user" });
    const company = await companies.create({
      legalName: "Doc SA",
      cuit: "20298765439",
      cuitCommitment: "d".repeat(64),
      rubro: "Servicios",
      isLocalJujuy: true,
      capabilities: {},
      authorityWallet: owner.wallet,
      status: "PENDING_VERIFICATION",
      consentAt: new Date(),
      createdBy: owner.id,
    });

    const d1 = await documents.create(newDoc(company.id, owner.id));
    const d2 = await documents.create(
      newDoc(company.id, owner.id, {
        docType: "ESTATUTO",
        expiresAt: "2020-01-01", // vencido
      }),
    );
    const d3 = await documents.create(
      newDoc(company.id, owner.id, { docType: "OTRO" }),
    );

    // listByCompany: 3 docs ordenados por createdAt.
    const all = await documents.listByCompany(company.id);
    expect(all.map((d) => d.id)).toEqual([d1.id, d2.id, d3.id]);

    // Solo aprobados y vigentes.
    await documents.updateReview(d1.id, { review: "APPROVED", reviewedBy: owner.id });
    await documents.updateReview(d2.id, { review: "APPROVED", reviewedBy: owner.id }); // aprobado pero vencido
    const now = new Date("2026-06-01");
    const active = await documents.listActiveApprovedByCompany(company.id, now);
    expect(active.map((d) => d.id)).toEqual([d1.id]);
    const afterReview = await documents.findById(d1.id);
    expect(afterReview?.review).toBe("APPROVED");
    expect(afterReview?.reviewedBy).toBe(owner.id);

    // softDelete oculta de findById/listByCompany.
    await documents.softDelete(d3.id);
    expect(await documents.findById(d3.id)).toBeNull();
    expect((await documents.listByCompany(company.id)).map((d) => d.id)).toEqual([
      d1.id,
      d2.id,
    ]);
  });
});
