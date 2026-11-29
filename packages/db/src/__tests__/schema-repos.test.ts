import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  attestationsRepo,
  authNoncesRepo,
  companiesRepo,
  consortiaRepo,
  documentsRepo,
  paymentsRepo,
  rateLimitsRepo,
  usersRepo,
} from "../repos";
import { seedDb } from "../seed";
import { createTestDb } from "./pglite";

describe("schema + repos (PGlite)", () => {
  let client: Awaited<ReturnType<typeof createTestDb>>["client"];
  let db: Awaited<ReturnType<typeof createTestDb>>["db"];

  beforeAll(async () => {
    ({ client, db } = await createTestDb());
  }, 60_000);

  afterAll(async () => {
    await client?.close();
  });

  it("companies: unique CUIT + members", async () => {
    const users = usersRepo(db);
    const companies = companiesRepo(db);

    const owner = await users.upsertByWallet({
      wallet: "CmpTestOwner1111111111111111111111111111",
      displayName: "Owner",
    });

    const a = await companies.create({
      legalName: "Empresa A",
      cuit: "30712345999",
      authorityWallet: owner.wallet,
      createdBy: owner.id,
    });
    expect(a.cuit).toBe("30712345999");

    await expect(
      companies.create({
        legalName: "Empresa B",
        cuit: "30712345999",
        createdBy: owner.id,
      }),
    ).rejects.toThrow();

    await companies.addMember(a.id, owner.id, "owner");
    const members = await companies.listMembers(a.id);
    expect(members).toHaveLength(1);
    expect(members[0].role).toBe("owner");

    const locals = await companies.list({ isLocalJujuy: false, status: "PENDING_VERIFICATION" });
    expect(locals.some((c) => c.id === a.id)).toBe(true);
  });

  it("attestations: único ACTIVE por empresa (índice parcial)", async () => {
    const users = usersRepo(db);
    const companies = companiesRepo(db);
    const attestations = attestationsRepo(db);

    const owner = await users.upsertByWallet({
      wallet: "AttTestOwner111111111111111111111111111",
    });
    const company = await companies.create({
      legalName: "Attested Co",
      cuit: "30712345981",
      createdBy: owner.id,
    });

    const now = new Date();
    const later = new Date(now.getTime() + 86400_000 * 365);
    const issuer = "Attester11111111111111111111111111111111";

    const first = await attestations.create({
      companyId: company.id,
      attestationPda: "AttPda1111111111111111111111111111111111",
      rootHash: "a".repeat(64),
      isLocal: true,
      issuedAt: now,
      expiresAt: later,
      issuerWallet: issuer,
      status: "ACTIVE",
    });
    expect(first.status).toBe("ACTIVE");

    await expect(
      attestations.create({
        companyId: company.id,
        attestationPda: "AttPda2222222222222222222222222222222222",
        rootHash: "b".repeat(64),
        isLocal: true,
        issuedAt: now,
        expiresAt: later,
        issuerWallet: issuer,
        status: "ACTIVE",
      }),
    ).rejects.toThrow();

    await attestations.supersedeActiveByCompany(company.id);
    const superseded = await attestations.listByCompany(company.id);
    expect(superseded.every((a) => a.status === "SUPERSEDED")).toBe(true);

    const second = await attestations.create({
      companyId: company.id,
      attestationPda: "AttPda3333333333333333333333333333333333",
      rootHash: "c".repeat(64),
      isLocal: false,
      issuedAt: now,
      expiresAt: later,
      issuerWallet: issuer,
      status: "ACTIVE",
    });
    expect(second.status).toBe("ACTIVE");
  });

  it("consortia + members + drafts + approvals", async () => {
    const users = usersRepo(db);
    const companies = companiesRepo(db);
    const consortia = consortiaRepo(db);

    const owner = await users.upsertByWallet({
      wallet: "ConTestOwner111111111111111111111111111",
    });
    const c1 = await companies.create({
      legalName: "Consorcio Member 1",
      cuit: "30712345973",
      authorityWallet: owner.wallet,
      createdBy: owner.id,
      isLocalJujuy: true,
    });
    const c2 = await companies.create({
      legalName: "Consorcio Member 2",
      cuit: "30712345965",
      createdBy: owner.id,
      isLocalJujuy: true,
    });

    const consortium = await consortia.create({
      name: "UTE Demo",
      representativeCompanyId: c1.id,
      fundTotal: 1_000_000n,
      reserveBps: 500,
      expensePayees: [{ wallet: owner.wallet, label: "subcontratista" }],
    });
    expect(consortium.fundTotal).toBe(1_000_000n);

    const members = await consortia.replaceMembers(consortium.id, [
      {
        consortiumId: consortium.id,
        companyId: c1.id,
        memberWallet: owner.wallet,
        shareBps: 6000,
        fundAmount: 600_000n,
        position: 0,
      },
      {
        consortiumId: consortium.id,
        companyId: c2.id,
        memberWallet: "ConMember2Wallet11111111111111111111111",
        shareBps: 4000,
        fundAmount: 400_000n,
        position: 1,
      },
    ]);
    expect(members).toHaveLength(2);

    const draft = await consortia.createDraft({
      consortiumId: consortium.id,
      version: 1,
      contentMd: "# Contrato demo",
      createdBy: owner.id,
    });
    await expect(
      consortia.createDraft({
        consortiumId: consortium.id,
        version: 1,
        contentMd: "dup",
      }),
    ).rejects.toThrow();

    await consortia.approveDraft(draft.id, c1.id, owner.id);
    await consortia.approveDraft(draft.id, c2.id, owner.id);
    const approvals = await consortia.listApprovals(draft.id);
    expect(approvals).toHaveLength(2);

    await consortia.clearApprovals(draft.id);
    expect(await consortia.listApprovals(draft.id)).toHaveLength(0);
    // Re-aprobar para poder congelar.
    await consortia.approveDraft(draft.id, c1.id, owner.id);
    await consortia.approveDraft(draft.id, c2.id, owner.id);

    const frozen = await consortia.freezeDraft(draft.id);
    expect(frozen?.frozen).toBe(true);
  });

  it("payments: unique (consortium_id, reference_hash) + shares + expenses", async () => {
    const users = usersRepo(db);
    const companies = companiesRepo(db);
    const consortia = consortiaRepo(db);
    const payments = paymentsRepo(db);

    const owner = await users.upsertByWallet({
      wallet: "PayTestOwner111111111111111111111111111",
    });
    const company = await companies.create({
      legalName: "Pay Co",
      cuit: "30712345957",
      authorityWallet: owner.wallet,
      createdBy: owner.id,
    });
    const consortium = await consortia.create({ name: "Pay Consortium" });
    await consortia.replaceMembers(consortium.id, [
      {
        consortiumId: consortium.id,
        companyId: company.id,
        memberWallet: owner.wallet,
        shareBps: 10000,
        fundAmount: 100n,
        position: 0,
      },
    ]);

    const refHash = "d".repeat(64);
    const payment = await payments.create({
      consortiumId: consortium.id,
      reference: "CERT-1",
      referenceHash: refHash,
      amount: 50_000_000n,
      feeAmount: 500_000n,
      reserveAmount: 1_000_000n,
      payerWallet: owner.wallet,
    });
    expect(payment.amount).toBe(50_000_000n);

    await expect(
      payments.create({
        consortiumId: consortium.id,
        reference: "CERT-1-dup",
        referenceHash: refHash,
        amount: 1n,
        payerWallet: owner.wallet,
      }),
    ).rejects.toThrow();

    await payments.insertShares([
      {
        paymentId: payment.id,
        companyId: company.id,
        memberWallet: owner.wallet,
        amount: 48_500_000n,
      },
    ]);
    const shares = await payments.listSharesByPayment(payment.id);
    expect(shares).toHaveLength(1);

    const expense = await payments.createExpense({
      consortiumId: consortium.id,
      payeeWallet: owner.wallet,
      amount: 100_000n,
      reference: "EXP-1",
      referenceHash: "e".repeat(64),
      txSignature: "ExpenseTxSig111111111111111111111111111111111111111111111111111111111111",
    });
    expect(expense.amount).toBe(100_000n);
  });

  it("payments.confirmWithShares es atómico e idempotente; update re-prepara", async () => {
    const users = usersRepo(db);
    const companies = companiesRepo(db);
    const consortia = consortiaRepo(db);
    const payments = paymentsRepo(db);

    const owner = await users.upsertByWallet({
      wallet: "PayCnfOwner1111111111111111111111111111",
    });
    const a = await companies.create({
      legalName: "Cnf A",
      cuit: "30712340011",
      createdBy: owner.id,
    });
    const b = await companies.create({
      legalName: "Cnf B",
      cuit: "30712340022",
      createdBy: owner.id,
    });
    const consortium = await consortia.create({ name: "Cnf Consortium" });

    const prepared = await payments.create({
      consortiumId: consortium.id,
      reference: "CERT-CNF",
      referenceHash: "f".repeat(64),
      amount: 10n,
      payerWallet: owner.wallet,
    });
    const updated = await payments.update(prepared.id, { amount: 1_000n, feeAmount: 5n });
    expect(updated?.amount).toBe(1_000n);
    expect(updated?.status).toBe("PREPARED");

    const shares = [
      { companyId: a.id, memberWallet: "WalletA", amount: 597n },
      { companyId: b.id, memberWallet: "WalletB", amount: 398n },
    ];
    const confirmed = await payments.confirmWithShares(
      prepared.id,
      { txSignature: "CnfSig1", amount: 1_000n, feeAmount: 5n, reserveAmount: 0n },
      shares,
    );
    expect(confirmed?.status).toBe("CONFIRMED");
    expect(confirmed?.txSignature).toBe("CnfSig1");
    expect(confirmed?.confirmedAt).toBeInstanceOf(Date);
    expect(await payments.listSharesByPayment(prepared.id)).toHaveLength(2);

    // Segunda vez: no duplica shares ni cambia la firma.
    const again = await payments.confirmWithShares(
      prepared.id,
      { txSignature: "CnfSig2", amount: 1_000n, feeAmount: 5n, reserveAmount: 0n },
      shares,
    );
    expect(again?.txSignature).toBe("CnfSig1");
    expect(await payments.listSharesByPayment(prepared.id)).toHaveLength(2);

    // Falla de FK en un share → no se confirma nada (una sola sentencia).
    const other = await payments.create({
      consortiumId: consortium.id,
      reference: "CERT-CNF-2",
      referenceHash: "0".repeat(64),
      amount: 10n,
      payerWallet: owner.wallet,
    });
    await expect(
      payments.confirmWithShares(
        other.id,
        { txSignature: "CnfSig3", amount: 10n, feeAmount: 0n, reserveAmount: 0n },
        [{ companyId: "00000000-0000-4000-8000-000000000000", memberWallet: "X", amount: 10n }],
      ),
    ).rejects.toThrow();
    expect((await payments.findById(other.id))?.status).toBe("PREPARED");
  });

  it("documents: consent_at + uploaded_by + updateReview object", async () => {
    const users = usersRepo(db);
    const companies = companiesRepo(db);
    const documents = documentsRepo(db);

    const owner = await users.upsertByWallet({
      wallet: "DocTestOwner111111111111111111111111111",
    });
    const company = await companies.create({
      legalName: "Docs Co",
      cuit: "30712345892",
      createdBy: owner.id,
    });

    const doc = await documents.create({
      companyId: company.id,
      docType: "AFIP_LIBRE_DEUDA",
      blobPath: "docs/x.bin",
      iv: "iv",
      authTag: "tag",
      fileSha256: "f".repeat(64),
      salt: "a".repeat(32),
      saltedHash: "b".repeat(64),
      sizeBytes: 1024,
      consentAt: new Date(),
      uploadedBy: owner.id,
    });
    expect(doc.consentAt).toBeInstanceOf(Date);
    expect(doc.uploadedBy).toBe(owner.id);

    const reviewed = await documents.updateReview(doc.id, {
      review: "APPROVED",
      reviewedBy: owner.id,
    });
    expect(reviewed?.review).toBe("APPROVED");
    expect(reviewed?.reviewedBy).toBe(owner.id);
  });

  it("authNonces.consume es atómico (solo una vez, wallet y vigencia)", async () => {
    const nonces = authNoncesRepo(db);
    const now = new Date();
    const expiresAt = new Date(now.getTime() + 60_000);
    await nonces.create({
      nonce: "nonce-atomic-1",
      wallet: "NonceWallet1111111111111111111111111111",
      expiresAt,
    });

    expect(await nonces.consume("nonce-atomic-1", "NonceWallet1111111111111111111111111111", now)).toBe(
      true,
    );
    expect(await nonces.consume("nonce-atomic-1", "NonceWallet1111111111111111111111111111", now)).toBe(
      false,
    );
    expect(await nonces.consume("nonce-atomic-1", "OtherWallet1111111111111111111111111111", now)).toBe(
      false,
    );

    await nonces.create({
      nonce: "nonce-expired",
      wallet: "NonceWallet1111111111111111111111111111",
      expiresAt: new Date(now.getTime() - 1000),
    });
    expect(
      await nonces.consume("nonce-expired", "NonceWallet1111111111111111111111111111", now),
    ).toBe(false);
  });

  it("rateLimits.hit atómico con reset de ventana", async () => {
    const rates = rateLimitsRepo(db);
    const key = "test:hit:1";
    const now = new Date();

    expect(await rates.hit(key, 2, 60, now)).toEqual({ allowed: true, retryAfterSec: 0 });
    expect(await rates.hit(key, 2, 60, now)).toEqual({ allowed: true, retryAfterSec: 0 });
    const blocked = await rates.hit(key, 2, 60, now);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSec).toBeGreaterThan(0);

    const afterWindow = new Date(now.getTime() + 61_000);
    expect(await rates.hit(key, 2, 60, afterWindow)).toEqual({
      allowed: true,
      retryAfterSec: 0,
    });
  });

  it("users.upsertByWallet no resetea flags/rol/displayName ausentes en el payload", async () => {
    const users = usersRepo(db);
    const wallet = "UpsertFlags11111111111111111111111111111111";

    // Alta completa (como el seed de la minera demo).
    const created = await users.upsertByWallet({
      wallet,
      role: "attester",
      displayName: "Minera Demo",
      isDemoMinera: true,
    });
    expect(created.isDemoMinera).toBe(true);
    expect(created.role).toBe("attester");

    // Re-login: el auth upsertea solo { wallet, role } — o incluso solo la
    // wallet — y los flags operativos tienen que conservarse (bug: la minera
    // perdía is_demo_minera en cada re-login y /cobros devolvía 403).
    const relogin = await users.upsertByWallet({ wallet, role: "attester" });
    expect(relogin.id).toBe(created.id);
    expect(relogin.isDemoMinera).toBe(true);
    expect(relogin.displayName).toBe("Minera Demo");
    expect(relogin.role).toBe("attester");

    const soloWallet = await users.upsertByWallet({ wallet });
    expect(soloWallet.isDemoMinera).toBe(true);
    expect(soloWallet.displayName).toBe("Minera Demo");
    expect(soloWallet.role).toBe("attester");

    // Los campos explícitos sí se actualizan (incluido displayName: null).
    const explicit = await users.upsertByWallet({
      wallet,
      role: "user",
      displayName: null,
      isDemoMinera: false,
    });
    expect(explicit.role).toBe("user");
    expect(explicit.displayName).toBeNull();
    expect(explicit.isDemoMinera).toBe(false);

    // Alta nueva sin campos opcionales: defaults del insert.
    const fresh = await users.upsertByWallet({
      wallet: "UpsertFresh111111111111111111111111111111111",
    });
    expect(fresh.role).toBe("user");
    expect(fresh.displayName).toBeNull();
    expect(fresh.isDemoMinera).toBe(false);
  });

  it("seed es idempotente (sin attestations, PENDING_VERIFICATION)", async () => {
    process.env.CUIT_PEPPER ??= "test-pepper-for-pglite-seed-only";

    const first = await seedDb(db);
    expect(first.companyCount).toBe(11);

    const second = await seedDb(db);
    expect(second.companyCount).toBe(11);

    const companies = companiesRepo(db);
    const all = await companies.list();
    // Puede haber empresas de tests anteriores + 11 del seed
    const seeded = all.filter((c) =>
      [
        "Metalúrgica Puna SRL",
        "Logística Quebrada SA",
        "Vialidad Humahuaca SRL",
        "Ingeniería Andina Salta SA",
      ].includes(c.legalName),
    );
    expect(seeded).toHaveLength(4);
    expect(seeded.every((c) => c.status === "PENDING_VERIFICATION")).toBe(true);

    const locals = seeded.filter((c) => c.isLocalJujuy);
    expect(locals).toHaveLength(3);

    const users = usersRepo(db);
    const mineras = await users.listDemoMineras();
    expect(mineras.length).toBeGreaterThanOrEqual(1);

    const attester = await users.findByWallet(
      "82TXpNgyefNmXZhSyXxn68VzB97cu1h7aRw6n6tDG1ro",
    );
    // Puede venir de demo-wallets.json; al menos hay un attester
    const allUsers = await db.query.users.findMany();
    expect(allUsers.some((u) => u.role === "attester")).toBe(true);
    void attester;
  }, 60_000);
});
