import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { resetSessionForTests, setSessionForTests, type Session } from "@hacka/backend/auth/session";
import { FakeChain } from "@hacka/backend/chain/fake";
import { overrideContainer, resetContainer } from "@hacka/backend/container";
import { MemoryAuditLog } from "@hacka/backend/ports/memory/audit";
import { InMemoryCompaniesStore } from "@hacka/backend/ports/memory/companies";
import { InMemoryPaymentsStore } from "@hacka/backend/ports/memory/payments";
import type { UserRecord, UsersStore } from "@hacka/backend/ports/users";
import { InMemoryConsortiaStore } from "@hacka/backend/ports/memory/consortia";
import type { ConsortiumRecord } from "@hacka/backend/ports/consortia";
import { handleDistributePaymentConfirmed } from "@hacka/backend/services/payment.service";
import { ListPaymentsResponse, PreparePaymentResponse } from "@hacka/shared/api/payments";
import { referenceHash } from "@hacka/shared/hashing";

import * as listRoute from "./route";
import * as prepareRoute from "./prepare/route";

vi.mock("next/server", () => ({
  connection: vi.fn(async () => undefined),
}));

const BASE = "http://localhost:3000";
const W = (c: string) => c.repeat(32).slice(0, 32) + "1111111111";
const WALLETS = {
  minera: W("M"),
  user: W("U"),
  a: W("A"),
  b: W("B"),
  c: W("C"),
  pda: W("P"),
};

const minera: Session = {
  userId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  wallet: WALLETS.minera,
  role: "user",
};
const plainUser: Session = {
  userId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
  wallet: WALLETS.user,
  role: "user",
};

class TestUsers implements UsersStore {
  constructor(private readonly users: UserRecord[]) {}
  async findById(id: string) {
    return this.users.find((u) => u.id === id) ?? null;
  }
  async findByWallet(wallet: string) {
    return this.users.find((u) => u.wallet === wallet) ?? null;
  }
  async upsertByWallet(): Promise<UserRecord> {
    throw new Error("no usado");
  }
}

const CONSORTIUM_ID = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
let companies: InMemoryCompaniesStore;
let consortia: InMemoryConsortiaStore;
let payments: InMemoryPaymentsStore;
let companyIds: string[];

async function seedConsortium(
  patch: Partial<Pick<ConsortiumRecord, "status" | "reserveBps">> = {},
) {
  await consortia.create(
    {
      id: CONSORTIUM_ID,
      name: "Consorcio Pagos",
      tenderId: null,
      onchainId: BigInt(1),
      creatorWallet: WALLETS.a,
      consortiumPda: WALLETS.pda,
      fundVault: null,
      representativeCompanyId: companyIds[0],
      status: "AWARDED",
      deadlineAt: null,
      fundTotal: BigInt(0),
      localShareBps: 10000,
      bidGuaranteePolicy: null,
      reserveBps: 0,
      reserveVault: null,
      expensePayees: [],
      contractDraftId: null,
      contractHash: null,
      tenderRefHash: null,
      createTx: null,
      outcomeTx: null,
      lastReconciledAt: null,
      ...patch,
    },
    [
      { companyId: companyIds[0], memberWallet: WALLETS.a, shareBps: 4500, fundAmount: BigInt(0), position: 0 },
      { companyId: companyIds[1], memberWallet: WALLETS.b, shareBps: 3500, fundAmount: BigInt(0), position: 1 },
      { companyId: companyIds[2], memberWallet: WALLETS.c, shareBps: 2000, fundAmount: BigInt(0), position: 2 },
    ],
  );
}

beforeEach(async () => {
  companies = new InMemoryCompaniesStore();
  consortia = new InMemoryConsortiaStore();
  payments = new InMemoryPaymentsStore();
  companyIds = [];
  for (const [i, name] of ["Andinos SRL", "Puna SA", "Servicios SA"].entries()) {
    const c = await companies.create({
      legalName: name,
      cuit: `3071234500${i}`,
      cuitCommitment: "0".repeat(64),
      rubro: "logística",
      isLocalJujuy: true,
      capabilities: {},
      authorityWallet: null,
      status: "VERIFIED",
      consentAt: null,
      createdBy: plainUser.userId,
    });
    companyIds.push(c.id);
  }
  await seedConsortium();
  overrideContainer({
    usersStore: new TestUsers([
      { id: minera.userId, wallet: minera.wallet, role: "user", displayName: null, isDemoMinera: true },
      { id: plainUser.userId, wallet: plainUser.wallet, role: "user", displayName: null, isDemoMinera: false },
    ]),
    companiesStore: companies,
    consortiaStore: consortia,
    paymentsStore: payments,
    auditLog: new MemoryAuditLog(),
    txBuilder: new FakeChain(),
  });
  setSessionForTests(minera);
});

afterEach(() => {
  resetContainer();
  resetSessionForTests();
});

const params = { params: Promise.resolve({ id: CONSORTIUM_ID }) };

function prepare(body: unknown) {
  return prepareRoute.POST(
    new Request(`${BASE}/api/consortia/${CONSORTIUM_ID}/payments/prepare`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    }),
    params,
  );
}

const AMOUNT = "50000000000"; // 50.000 USDC

async function prepared(reference = "CERT-001") {
  const res = await prepare({ reference, amount: AMOUNT });
  expect(res.status).toBe(200);
  return PreparePaymentResponse.parse((await res.json()).data);
}

async function eventFor(p: { referenceHash: string }, signature = "SigOk1", overrides: Record<string, unknown> = {}) {
  return FakeChain.event(
    "DISTRIBUTE_PAYMENT",
    signature,
    { consortium: WALLETS.pda, payer: WALLETS.minera },
    { referenceHash: p.referenceHash, amount: BigInt(AMOUNT), ...overrides },
  );
}

describe("POST /api/consortia/:id/payments/prepare", () => {
  it("minera demo → tx sin firmar + preview 250 fee y 45/35/20; guarda PREPARED", async () => {
    const data = await prepared();
    expect(data.kind).toBe("DISTRIBUTE_PAYMENT");
    expect(data.entityId).toBe(data.paymentId);
    expect(data.referenceHash).toBe(await referenceHash(CONSORTIUM_ID, "CERT-001"));
    expect(Buffer.from(data.unsignedTx.base64, "base64").toString()).toContain(
      `distributePayment:${WALLETS.pda}:${AMOUNT}`,
    );
    expect(data.preview.fee).toBe("250000000");
    expect(data.preview.shares.map((s) => s.amount)).toEqual([
      "22387500000",
      "17412500000",
      "9950000000",
    ]);
    const stored = await payments.findById(data.paymentId);
    expect(stored?.status).toBe("PREPARED");
    expect(stored?.feeAmount).toBe(BigInt(250_000_000));
  });

  it("preview con cascada (reserveBps 1000)", async () => {
    await seedConsortium({ reserveBps: 1000 });
    const data = await prepared();
    expect(data.preview.reserve).toBe("4975000000");
    expect(data.preview.distributable).toBe("44775000000");
  });

  it("usuario que no es minera demo → 403", async () => {
    setSessionForTests(plainUser);
    const res = await prepare({ reference: "CERT-001", amount: AMOUNT });
    expect(res.status).toBe(403);
  });

  it("attester puede preparar", async () => {
    setSessionForTests({ ...plainUser, role: "attester" });
    const res = await prepare({ reference: "CERT-001", amount: AMOUNT });
    expect(res.status).toBe(200);
  });

  it("consorcio no AWARDED → 409", async () => {
    await seedConsortium({ status: "SEALED" });
    const res = await prepare({ reference: "CERT-001", amount: AMOUNT });
    expect(res.status).toBe(409);
  });

  it("amount 0 → 400; consorcio inexistente → 404", async () => {
    expect((await prepare({ reference: "CERT-001", amount: "0" })).status).toBe(400);
    const res = await prepareRoute.POST(
      new Request(`${BASE}/x`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ reference: "X", amount: "1" }),
      }),
      { params: Promise.resolve({ id: "dddddddd-dddd-4ddd-8ddd-dddddddddddd" }) },
    );
    expect(res.status).toBe(404);
  });

  it("re-preparar un PREPARED reutiliza el pago; referencia ya cobrada → 409", async () => {
    const first = await prepared();
    const second = await prepared();
    expect(second.paymentId).toBe(first.paymentId);

    await handleDistributePaymentConfirmed(await eventFor(first), { entityId: first.paymentId });
    const res = await prepare({ reference: "CERT-001", amount: AMOUNT });
    expect(res.status).toBe(409);
    expect((await res.json()).error.code).toBe("CONFLICT");
  });
});

describe("handleDistributePaymentConfirmed", () => {
  it("guarda shares + CONFIRMED y es idempotente", async () => {
    const p = await prepared();
    const event = await eventFor(p);
    const r1 = await handleDistributePaymentConfirmed(event, { entityId: p.paymentId });
    expect(r1.alreadyConfirmed).toBe(false);
    expect(r1.payment.status).toBe("CONFIRMED");
    expect(r1.payment.txSignature).toBe("SigOk1");
    expect(r1.payment.shares.map((s) => s.amount)).toEqual([
      BigInt(22_387_500_000),
      BigInt(17_412_500_000),
      BigInt(9_950_000_000),
    ]);

    const r2 = await handleDistributePaymentConfirmed(event, { entityId: p.paymentId });
    expect(r2.alreadyConfirmed).toBe(true);
    expect(r2.payment.shares).toHaveLength(3);

    // Sin entityId: resuelve por PDA + referenceHash (y por firma).
    const r3 = await handleDistributePaymentConfirmed(event);
    expect(r3.alreadyConfirmed).toBe(true);
  });

  it("usa fee/reserve/shares del evento si vienen (y deben cuadrar)", async () => {
    const p = await prepared();
    const r = await handleDistributePaymentConfirmed(
      await eventFor(p, "SigChain", {
        fee: "500000000",
        reserve: "0",
        shares: ["22275000000", "17325000000", "9900000000"],
      }),
      { entityId: p.paymentId },
    );
    expect(r.payment.feeAmount).toBe(BigInt(500_000_000));
    expect(r.payment.shares[2].amount).toBe(BigInt(9_900_000_000));

    const q = await prepared("CERT-002");
    await expect(
      handleDistributePaymentConfirmed(
        await eventFor(q, "SigBad", { fee: "1", shares: ["1", "2", "3"] }),
        { entityId: q.paymentId },
      ),
    ).rejects.toMatchObject({ code: "CHAIN_MISMATCH" });
  });

  it("evento que no coincide (monto, referencia, consorcio) → CHAIN_MISMATCH y no confirma", async () => {
    const p = await prepared();
    await expect(
      handleDistributePaymentConfirmed(
        await eventFor(p, "SigX", { amount: BigInt(1) }),
        { entityId: p.paymentId },
      ),
    ).rejects.toMatchObject({ code: "CHAIN_MISMATCH" });
    await expect(
      handleDistributePaymentConfirmed(
        await eventFor({ referenceHash: "a".repeat(64) }, "SigY"),
        { entityId: p.paymentId },
      ),
    ).rejects.toMatchObject({ code: "CHAIN_MISMATCH" });
    const otherPda = FakeChain.event(
      "DISTRIBUTE_PAYMENT",
      "SigZ",
      { consortium: WALLETS.a },
      { referenceHash: p.referenceHash, amount: AMOUNT },
    );
    await expect(
      handleDistributePaymentConfirmed(otherPda, { entityId: p.paymentId }),
    ).rejects.toMatchObject({ code: "CHAIN_MISMATCH" });
    await expect(
      handleDistributePaymentConfirmed(
        FakeChain.event("SIGN_AND_FUND", "SigK", { consortium: WALLETS.pda }, {}),
        { entityId: p.paymentId },
      ),
    ).rejects.toMatchObject({ code: "CHAIN_MISMATCH" });
    expect((await payments.findById(p.paymentId))?.status).toBe("PREPARED");
  });

  it("otra firma sobre un pago ya confirmado → CONFLICT", async () => {
    const p = await prepared();
    await handleDistributePaymentConfirmed(await eventFor(p, "Sig1"), { entityId: p.paymentId });
    await expect(
      handleDistributePaymentConfirmed(await eventFor(p, "Sig2"), { entityId: p.paymentId }),
    ).rejects.toMatchObject({ code: "CONFLICT" });
  });
});

describe("GET /api/consortia/:id/payments", () => {
  const list = () =>
    listRoute.GET(new Request(`${BASE}/api/consortia/${CONSORTIUM_ID}/payments`), params);

  it("miembro ve el historial con razón social y bps; extraño → 403", async () => {
    const p = await prepared();
    await handleDistributePaymentConfirmed(await eventFor(p), { entityId: p.paymentId });

    setSessionForTests(plainUser);
    expect((await list()).status).toBe(403);

    await companies.addMember(companyIds[1], plainUser.userId, "owner");
    const res = await list();
    expect(res.status).toBe(200);
    const data = ListPaymentsResponse.parse((await res.json()).data);
    expect(data.items).toHaveLength(1);
    expect(data.items[0].status).toBe("CONFIRMED");
    expect(data.items[0].shares[0]).toMatchObject({
      legalName: "Andinos SRL",
      shareBps: 4500,
      amount: "22387500000",
      wallet: WALLETS.a,
    });
  });

  it("minera demo puede listar", async () => {
    await prepared();
    const res = await list();
    expect(res.status).toBe(200);
    expect((await res.json()).data.items[0].status).toBe("PREPARED");
  });
});
