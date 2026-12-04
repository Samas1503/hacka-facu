import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  resetSessionForTests,
  setSessionForTests,
  type Session,
} from "@hacka/backend/auth/session";
import { FakeChain } from "@hacka/backend/chain/fake";
import {
  getConsortiaStore,
  getContractsStore,
  overrideContainer,
  resetContainer,
} from "@hacka/backend/container";
import { MemoryAuditLog } from "@hacka/backend/ports/memory/audit";
import { InMemoryCompaniesStore } from "@hacka/backend/ports/memory/companies";
import { InMemoryConsortiaStore } from "@hacka/backend/ports/memory/consortia";
import { InMemoryContractsStore } from "@hacka/backend/ports/memory/contracts";
import { InMemoryPaymentsStore } from "@hacka/backend/ports/memory/payments";
import type { UserRecord, UsersStore } from "@hacka/backend/ports/users";
import {
  MemoryAttestationsReader,
  MemoryTendersReader,
} from "@hacka/backend/services/consortium.deps";
import {
  ListPaymentsResponse,
  PreparePaymentResponse,
} from "@hacka/shared/api/payments";

import * as consortiaRoute from "../../route";
import * as txActionRoute from "../tx/[action]/route";
import * as confirmRoute from "../../../tx/confirm/route";
import * as listRoute from "./route";
import * as prepareRoute from "./prepare/route";

vi.mock("next/server", () => ({
  connection: vi.fn(async () => undefined),
}));

const BASE = "http://localhost:3000";
const W1 = "HN7cABqLq46Es1jh92dQQisAq662SmxELLLsHHe4YWrH";
const W2 = "AndinosJuj11111111111111111111111111111111";
const W3 = "MetaPunaJy11111111111111111111111111111111";
const WM = "MineraDemo11111111111111111111111111111111";
const TENDER_ID = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";

const user = (n: number, wallet: string): Session => ({
  userId: `${n}${n}${n}${n}${n}${n}${n}${n}-${n}${n}${n}${n}-4${n}${n}${n}-8${n}${n}${n}-${String(n).repeat(12)}`,
  wallet,
  role: "user",
});
const user1 = user(1, W1);
const user2 = user(2, W2);
const user3 = user(3, W3);
const minera = user(9, WM);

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

let companies: InMemoryCompaniesStore;
let consortia: InMemoryConsortiaStore;
let payments: InMemoryPaymentsStore;
let chain: FakeChain;
let companyIds: string[];

function post(url: string, body: unknown): Request {
  return new Request(`${BASE}${url}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

const routeParams = (record: Record<string, string>) => ({
  params: Promise.resolve(record),
});

async function confirm(signature: string, kind: string, entityId: string) {
  return confirmRoute.POST(post("/api/tx/confirm", { signature, kind, entityId }));
}

beforeEach(async () => {
  companies = new InMemoryCompaniesStore();
  consortia = new InMemoryConsortiaStore();
  payments = new InMemoryPaymentsStore();
  chain = new FakeChain();
  const attestations = new MemoryAttestationsReader();
  const tenders = new MemoryTendersReader();
  tenders.seed({
    id: TENDER_ID,
    title: "Pliego demo",
    requiredLocalBps: 3000,
    requirements: {
      title: "Pliego demo",
      miningCompany: "Minera",
      deadline: null,
      requiredLocalBps: 3000,
      minFleet: { trucks: 3, machines: 1 },
      requiredCertifications: ["ISO_9001"],
      requiredExperienceYears: 3,
      requiredServices: ["transporte_mineral"],
      bidGuaranteePct: null,
      estimatedAmountUsd: null,
    },
  });
  companyIds = [];
  const specs = [
    { name: "Andinos SRL", cuit: "20123456786", s: user1 },
    { name: "Puna SA", cuit: "23111222339", s: user2 },
    { name: "Servicios SA", cuit: "30707070701", s: user3 },
  ];
  for (const sp of specs) {
    const c = await companies.create({
      legalName: sp.name,
      cuit: sp.cuit,
      cuitCommitment: "a".repeat(64),
      rubro: "logística",
      isLocalJujuy: true,
      capabilities: {
        fleet: { trucks: 5, machines: 1 },
        certifications: ["ISO_9001"],
        experienceYears: 5,
        services: ["transporte_mineral"],
      },
      authorityWallet: sp.s.wallet,
      status: "VERIFIED",
      consentAt: new Date(),
      createdBy: sp.s.userId,
    });
    await companies.addMember(c.id, sp.s.userId, "owner");
    attestations.seed({
      id: crypto.randomUUID(),
      companyId: c.id,
      attestationPda: `Attest${sp.s.wallet.slice(0, 20)}111111111111111111`,
      rootHash: "b".repeat(64),
      isLocal: true,
      issuedAt: new Date(),
      expiresAt: new Date(Date.now() + 60 * 24 * 60 * 60 * 1000),
      issuerWallet: "Attestro1111111111111111111111111111111111",
      status: "ACTIVE",
      txSignature: "sig",
      revokedReason: null,
    });
    companyIds.push(c.id);
  }
  overrideContainer({
    usersStore: new TestUsers([
      { id: minera.userId, wallet: WM, role: "user", displayName: null, isDemoMinera: true },
    ]),
    companiesStore: companies,
    consortiaStore: consortia,
    contractsStore: new InMemoryContractsStore(),
    paymentsStore: payments,
    attestationsReader: attestations,
    tendersReader: tenders,
    auditLog: new MemoryAuditLog(),
    txBuilder: chain,
    chainVerifier: chain,
    chainReader: chain,
  });
});

afterEach(() => {
  resetContainer();
  resetSessionForTests();
});

describe("flujo pagos de punta a punta (FakeChain)", () => {
  it("crear → sellar → AWARDED → prepare → /api/tx/confirm → pago CONFIRMED 45/35/20", async () => {
    // 1) Consorcio (#20)
    setSessionForTests(user1);
    let res = await consortiaRoute.POST(
      post("/api/consortia", {
        name: "UTE Pagos",
        tenderId: TENDER_ID,
        members: [
          { companyId: companyIds[0], shareBps: 4500, fundAmount: "1000000" },
          { companyId: companyIds[1], shareBps: 3500, fundAmount: "1000000" },
          { companyId: companyIds[2], shareBps: 2000, fundAmount: "1000000" },
        ],
        representativeCompanyId: companyIds[0],
        deadlineAt: new Date(Date.now() + 15 * 86_400_000).toISOString(),
      }),
    );
    expect(res.status).toBe(200);
    const id = (await res.json()).data.id as string;
    const hash = "c".repeat(64);
    const draft = await getContractsStore().createDraft({
      consortiumId: id,
      version: 1,
      contentMd: "# demo",
      sha256: hash,
    });
    await getContractsStore().freeze(draft.id);
    await getConsortiaStore().update(id, {
      contractHash: hash,
      contractDraftId: draft.id,
    });

    res = await txActionRoute.POST(
      post(`/api/consortia/${id}/tx/create`, {}),
      routeParams({ id, action: "create" }),
    );
    expect(res.status).toBe(200);
    const pda = (await consortia.findById(id))!.consortiumPda!;
    chain.seedVerified(
      "e2e-create",
      FakeChain.event("CREATE_CONSORTIUM", "e2e-create", { consortium: pda, signer: W1 }),
    );
    expect((await confirm("e2e-create", "CREATE_CONSORTIUM", id)).status).toBe(200);

    // 2) Sellar: 3× sign-fund
    for (const [s, sig] of [
      [user1, "e2e-sign-1"],
      [user2, "e2e-sign-2"],
      [user3, "e2e-sign-3"],
    ] as const) {
      setSessionForTests(s);
      res = await txActionRoute.POST(
        post(`/api/consortia/${id}/tx/sign-fund`, {}),
        routeParams({ id, action: "sign-fund" }),
      );
      expect(res.status).toBe(200);
      chain.seedVerified(
        sig,
        FakeChain.event("SIGN_AND_FUND", sig, {
          consortium: pda,
          signer: s.wallet,
          member: s.wallet,
        }),
      );
      expect((await confirm(sig, "SIGN_AND_FUND", id)).status).toBe(200);
    }
    expect((await consortia.findById(id))!.status).toBe("SEALED");

    // 3) Outcome awarded
    setSessionForTests(user1);
    res = await txActionRoute.POST(
      post(`/api/consortia/${id}/tx/outcome`, { awarded: true }),
      routeParams({ id, action: "outcome" }),
    );
    expect(res.status).toBe(200);
    chain.seedVerified(
      "e2e-outcome",
      FakeChain.event("SET_OUTCOME", "e2e-outcome", { consortium: pda, signer: W1 }, { awarded: true }),
    );
    expect((await confirm("e2e-outcome", "SET_OUTCOME", id)).status).toBe(200);
    expect((await consortia.findById(id))!.status).toBe("AWARDED");

    // 4) Minera demo prepara el cobro
    setSessionForTests(minera);
    const AMOUNT = "50000000000";
    res = await prepareRoute.POST(
      post(`/api/consortia/${id}/payments/prepare`, { reference: "CERT-001", amount: AMOUNT }),
      routeParams({ id }),
    );
    expect(res.status).toBe(200);
    const prep = PreparePaymentResponse.parse((await res.json()).data);
    expect(prep.kind).toBe("DISTRIBUTE_PAYMENT");

    // 5) Confirmación vía /api/tx/confirm (entityId = paymentId)
    chain.seedVerified(
      "e2e-pay",
      FakeChain.event(
        "DISTRIBUTE_PAYMENT",
        "e2e-pay",
        { consortium: pda, payer: WM, signer: WM },
        { referenceHash: prep.referenceHash, amount: AMOUNT },
      ),
    );
    res = await confirm("e2e-pay", "DISTRIBUTE_PAYMENT", prep.entityId);
    expect(res.status).toBe(200);
    expect((await res.json()).data).toMatchObject({
      status: "CONFIRMED",
      entityId: prep.paymentId,
    });
    const log = await consortia.findTxBySignature("e2e-pay");
    expect(log).toMatchObject({
      entityType: "payment",
      entityId: prep.paymentId,
      status: "CONFIRMED",
    });

    // Idempotente
    res = await confirm("e2e-pay", "DISTRIBUTE_PAYMENT", prep.entityId);
    expect((await res.json()).data.status).toBe("ALREADY_CONFIRMED");

    // 6) Historial
    res = await listRoute.GET(
      new Request(`${BASE}/api/consortia/${id}/payments`),
      routeParams({ id }),
    );
    expect(res.status).toBe(200);
    const list = ListPaymentsResponse.parse((await res.json()).data);
    expect(list.items).toHaveLength(1);
    const p = list.items[0];
    expect(p).toMatchObject({ status: "CONFIRMED", txSignature: "e2e-pay", feeAmount: "250000000" });
    expect(p.shares.map((s) => [s.legalName, s.shareBps, s.amount, s.wallet])).toEqual([
      ["Andinos SRL", 4500, "22387500000", W1],
      ["Puna SA", 3500, "17412500000", W2],
      ["Servicios SA", 2000, "9950000000", W3],
    ]);
    const total =
      BigInt(p.feeAmount) +
      BigInt(p.reserveAmount) +
      p.shares.reduce((a, s) => a + BigInt(s.amount), BigInt(0));
    expect(total).toBe(BigInt(AMOUNT));
  });

  it("DISTRIBUTE_PAYMENT de otro consorcio → 422 y tx_log MISMATCH con entityType payment", async () => {
    // Consorcio AWARDED sembrado directo en el store.
    const { consortium } = await consortia.create(
      {
        name: "UTE",
        tenderId: null,
        onchainId: BigInt(7),
        creatorWallet: W1,
        consortiumPda: "PdaReal111111111111111111111111111111111",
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
      },
      companyIds.map((companyId, i) => ({
        companyId,
        memberWallet: [W1, W2, W3][i],
        shareBps: [4500, 3500, 2000][i],
        fundAmount: BigInt(0),
        position: i,
      })),
    );
    setSessionForTests(minera);
    const res = await prepareRoute.POST(
      post(`/api/consortia/${consortium.id}/payments/prepare`, { reference: "X-1", amount: "1000000" }),
      routeParams({ id: consortium.id }),
    );
    const prep = PreparePaymentResponse.parse((await res.json()).data);
    chain.seedVerified(
      "e2e-bad",
      FakeChain.event(
        "DISTRIBUTE_PAYMENT",
        "e2e-bad",
        { consortium: "PdaOtro111111111111111111111111111111111", payer: WM, signer: WM },
        { referenceHash: prep.referenceHash, amount: "1000000" },
      ),
    );
    const r = await confirm("e2e-bad", "DISTRIBUTE_PAYMENT", prep.entityId);
    expect(r.status).toBe(422);
    expect(await consortia.findTxBySignature("e2e-bad")).toMatchObject({
      status: "MISMATCH",
      entityType: "payment",
      entityId: prep.paymentId,
    });
    expect((await payments.findById(prep.paymentId))?.status).toBe("PREPARED");
  });
});
