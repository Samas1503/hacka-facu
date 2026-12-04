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
import { InMemoryCompaniesStore } from "@hacka/backend/ports/memory/companies";
import { InMemoryConsortiaStore } from "@hacka/backend/ports/memory/consortia";
import { InMemoryContractsStore } from "@hacka/backend/ports/memory/contracts";
import {
  MemoryAttestationsReader,
  MemoryTendersReader,
} from "@hacka/backend/services/consortium.deps";

import * as consortiaRoute from "./route";
import * as consortiumRoute from "./[id]/route";
import * as compatibilityRoute from "./[id]/compatibility/route";
import * as txActionRoute from "./[id]/tx/[action]/route";
import * as confirmRoute from "../tx/confirm/route";
import * as verifyRoute from "../verify/[pda]/route";

vi.mock("next/server", () => ({
  connection: vi.fn(async () => undefined),
}));

const BASE = "http://localhost:3000";

const W1 = "HN7cABqLq46Es1jh92dQQisAq662SmxELLLsHHe4YWrH";
const W2 = "AndinosJuj11111111111111111111111111111111";
const W3 = "MetaPunaJy11111111111111111111111111111111";

const user1: Session = {
  userId: "11111111-1111-4111-8111-111111111111",
  wallet: W1,
  role: "user",
};
const user2: Session = {
  userId: "22222222-2222-4222-8222-222222222222",
  wallet: W2,
  role: "user",
};
const user3: Session = {
  userId: "33333333-3333-4333-8333-333333333333",
  wallet: W3,
  role: "user",
};
const stranger: Session = {
  userId: "44444444-4444-4444-8444-444444444444",
  wallet: "LogiCbaSur11111111111111111111111111111111",
  role: "user",
};

const TENDER_ID = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
const HASH_CONTRACT =
  "c3d4e5f60718293a4b5c6d7e8f90123456789abcdef0123456789abcdef01ab2";

let companies: InMemoryCompaniesStore;
let consortia: InMemoryConsortiaStore;
let contracts: InMemoryContractsStore;
let attestations: MemoryAttestationsReader;
let tenders: MemoryTendersReader;
let chain: FakeChain;
let companyIds: string[];

function daysFromNow(days: number): string {
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
}

function postJson(url: string, body: unknown, method = "POST"): Request {
  return new Request(`${BASE}${url}`, {
    method,
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

function params(
  id: string,
  action?: string,
): { params: Promise<Record<string, string>> } {
  const record: Record<string, string> = { id };
  if (action) record.action = action;
  return { params: Promise.resolve(record) };
}

async function seedCompanies(): Promise<string[]> {
  const specs = [
    {
      legalName: "Local A",
      cuit: "20123456786",
      wallet: W1,
      local: true,
      userId: user1.userId,
    },
    {
      legalName: "Local B",
      cuit: "23111222339",
      wallet: W2,
      local: true,
      userId: user2.userId,
    },
    {
      legalName: "Local C",
      cuit: "30707070701",
      wallet: W3,
      local: true,
      userId: user3.userId,
    },
  ];
  const ids: string[] = [];
  for (const s of specs) {
    const c = await companies.create({
      legalName: s.legalName,
      cuit: s.cuit,
      cuitCommitment: "a".repeat(64),
      rubro: "logística",
      isLocalJujuy: s.local,
      capabilities: {
        fleet: { trucks: 5, machines: 1 },
        certifications: ["ISO_9001"],
        experienceYears: 5,
        services: ["transporte_mineral"],
      },
      authorityWallet: s.wallet,
      status: "VERIFIED",
      consentAt: new Date(),
      createdBy: s.userId,
    });
    await companies.addMember(c.id, s.userId, "owner");
    ids.push(c.id);
    attestations.seed({
      id: crypto.randomUUID(),
      companyId: c.id,
      attestationPda: `Attest${s.wallet.slice(0, 20)}111111111111111111`,
      rootHash: "b".repeat(64),
      isLocal: s.local,
      issuedAt: new Date(),
      expiresAt: new Date(Date.now() + 60 * 24 * 60 * 60 * 1000),
      issuerWallet: "Attestro1111111111111111111111111111111111",
      status: "ACTIVE",
      txSignature: "sig",
      revokedReason: null,
    });
  }
  return ids;
}

function draftBody(overrides: Record<string, unknown> = {}) {
  return {
    name: "Consorcio Demo",
    tenderId: TENDER_ID,
    members: [
      { companyId: companyIds[0], shareBps: 4000, fundAmount: "1000000" },
      { companyId: companyIds[1], shareBps: 3500, fundAmount: "1000000" },
      { companyId: companyIds[2], shareBps: 2500, fundAmount: "1000000" },
    ],
    representativeCompanyId: companyIds[0],
    deadlineAt: daysFromNow(15),
    ...overrides,
  };
}

async function createDraft(
  body: Record<string, unknown> = draftBody(),
): Promise<{ status: number; json: { data?: { id: string }; error?: { code: string } } }> {
  setSessionForTests(user1);
  const res = await consortiaRoute.POST(postJson("/api/consortia", body));
  return { status: res.status, json: await res.json() };
}

async function setContractHash(id: string): Promise<void> {
  const draft = await getContractsStore().createDraft({
    consortiumId: id,
    version: 1,
    contentMd: "# demo",
    sha256: HASH_CONTRACT,
    frozen: false,
  });
  await getContractsStore().freeze(draft.id);
  await getConsortiaStore().update(id, {
    contractHash: HASH_CONTRACT,
    contractDraftId: draft.id,
  });
}

beforeEach(async () => {
  companies = new InMemoryCompaniesStore();
  consortia = new InMemoryConsortiaStore();
  contracts = new InMemoryContractsStore();
  attestations = new MemoryAttestationsReader();
  tenders = new MemoryTendersReader();
  chain = new FakeChain();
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
  overrideContainer({
    companiesStore: companies,
    consortiaStore: consortia,
    contractsStore: contracts,
    attestationsReader: attestations,
    tendersReader: tenders,
    txBuilder: chain,
    chainVerifier: chain,
    chainReader: chain,
  });
  companyIds = await seedCompanies();
  setSessionForTests(user1);
});

afterEach(() => {
  resetContainer();
  resetSessionForTests();
});

describe("POST /api/consortia", () => {
  it("crea borrador OK", async () => {
    const { status, json } = await createDraft();
    expect(status).toBe(200);
    expect(json.data?.id).toBeTruthy();
    expect(json.data).toMatchObject({ status: "DRAFT", name: "Consorcio Demo" });
  });

  it("bps ≠ 10000 → 400", async () => {
    const { status, json } = await createDraft(
      draftBody({
        members: [
          { companyId: companyIds[0], shareBps: 5000, fundAmount: "1" },
          { companyId: companyIds[1], shareBps: 4000, fundAmount: "1" },
        ],
      }),
    );
    expect(status).toBe(400);
    expect(json.error?.code).toBe("VALIDATION");
  });

  it("1 socio → 400", async () => {
    const { status } = await createDraft(
      draftBody({
        members: [
          { companyId: companyIds[0], shareBps: 10000, fundAmount: "1" },
        ],
      }),
    );
    expect(status).toBe(400);
  });

  it("9 socios → 400", async () => {
    const extra: string[] = [];
    for (let i = 0; i < 6; i++) {
      const c = await companies.create({
        legalName: `Extra ${i}`,
        cuit: `20${String(10000000 + i).padStart(8, "0")}6`.slice(0, 11),
        cuitCommitment: "c".repeat(64),
        rubro: "x",
        isLocalJujuy: true,
        capabilities: {},
        authorityWallet: `ExtraWallet${i}11111111111111111111111111`.slice(0, 44),
        status: "VERIFIED",
        consentAt: null,
        createdBy: user1.userId,
      });
      await companies.addMember(c.id, user1.userId, "owner");
      extra.push(c.id);
    }
    const members = [
      ...companyIds.map((id, i) => ({
        companyId: id,
        shareBps: i === 0 ? 2000 : 1000,
        fundAmount: "1",
      })),
      ...extra.map((id) => ({
        companyId: id,
        shareBps: 1000,
        fundAmount: "1",
      })),
    ];
    // 3 + 6 = 9; ajustar bps a 10000
    members[0].shareBps = 2000;
    const { status } = await createDraft(draftBody({ members }));
    expect(status).toBe(400);
  });

  it("deadline > 30 días → 400", async () => {
    const { status, json } = await createDraft(
      draftBody({ deadlineAt: daysFromNow(31) }),
    );
    expect(status).toBe(400);
    expect(json.error?.code).toBe("VALIDATION");
  });
});

describe("PATCH /api/consortia/:id", () => {
  it("update fuera de DRAFT → 409", async () => {
    const { json } = await createDraft();
    const id = json.data!.id;
    await consortia.setStatus(id, "OPEN");
    setSessionForTests(user1);
    const res = await consortiumRoute.PATCH(
      postJson(`/api/consortia/${id}`, { name: "Nuevo" }, "PATCH"),
      params(id),
    );
    expect(res.status).toBe(409);
  });
});

describe("GET /api/consortia/:id/compatibility", () => {
  it("local < 30% → no ok", async () => {
    // Solo company 0 local; 1 y 2 no locales
    await companies.update(companyIds[1], { isLocalJujuy: false });
    await companies.update(companyIds[2], { isLocalJujuy: false });
    const { json } = await createDraft(
      draftBody({
        members: [
          { companyId: companyIds[0], shareBps: 2000, fundAmount: "1" },
          { companyId: companyIds[1], shareBps: 4000, fundAmount: "1" },
          { companyId: companyIds[2], shareBps: 4000, fundAmount: "1" },
        ],
      }),
    );
    const id = json.data!.id;
    const res = await compatibilityRoute.GET(
      new Request(`${BASE}/api/consortia/${id}/compatibility`),
      params(id),
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.localOk).toBe(false);
    expect(body.data.localShareBps).toBe(2000);
  });

  it("attestation vencida antes del deadline → no ok", async () => {
    const { json } = await createDraft();
    const id = json.data!.id;
    const c = await consortia.findById(id);
    attestations.seed({
      id: crypto.randomUUID(),
      companyId: companyIds[0],
      attestationPda: "AttestExpired111111111111111111111111111",
      rootHash: "d".repeat(64),
      isLocal: true,
      issuedAt: new Date(),
      expiresAt: new Date(c!.deadlineAt!.getTime() - 1000),
      issuerWallet: "Attestro1111111111111111111111111111111111",
      status: "ACTIVE",
      txSignature: null,
      revokedReason: null,
    });
    const res = await compatibilityRoute.GET(
      new Request(`${BASE}/api/consortia/${id}/compatibility`),
      params(id),
    );
    const body = await res.json();
    expect(body.data.attestationsOk).toBe(false);
  });
});

describe("POST /api/consortia/:id/tx/:action", () => {
  it("prepare create sin contrato → 409", async () => {
    const { json } = await createDraft();
    const id = json.data!.id;
    const res = await txActionRoute.POST(
      postJson(`/api/consortia/${id}/tx/create`, {}),
      params(id, "create"),
    );
    expect(res.status).toBe(409);
  });

  it("sign-fund por no miembro → 403", async () => {
    const { json } = await createDraft();
    const id = json.data!.id;
    await setContractHash(id);
    // Abrir artificialmente
    const prepared = await txActionRoute.POST(
      postJson(`/api/consortia/${id}/tx/create`, {}),
      params(id, "create"),
    );
    expect(prepared.status).toBe(200);
    const prepBody = await prepared.json();
    const storeRow = await consortia.findById(id);
    chain.seedVerified(
      "create-sig-1",
      FakeChain.event("CREATE_CONSORTIUM", "create-sig-1", {
        consortium: storeRow!.consortiumPda!,
        signer: user1.wallet,
      }),
    );
    await confirmRoute.POST(
      postJson("/api/tx/confirm", {
        signature: "create-sig-1",
        kind: "CREATE_CONSORTIUM",
        entityId: id,
      }),
    );

    setSessionForTests(stranger);
    const res = await txActionRoute.POST(
      postJson(`/api/consortia/${id}/tx/sign-fund`, {}),
      params(id, "sign-fund"),
    );
    expect(res.status).toBe(403);
    void prepBody;
  });

  it("refund antes del deadline → 409", async () => {
    const { json } = await createDraft();
    const id = json.data!.id;
    await setContractHash(id);
    await txActionRoute.POST(
      postJson(`/api/consortia/${id}/tx/create`, {}),
      params(id, "create"),
    );
    const storeRow = await consortia.findById(id);
    chain.seedVerified(
      "create-sig-2",
      FakeChain.event("CREATE_CONSORTIUM", "create-sig-2", {
        consortium: storeRow!.consortiumPda!,
        signer: user1.wallet,
      }),
    );
    await confirmRoute.POST(
      postJson("/api/tx/confirm", {
        signature: "create-sig-2",
        kind: "CREATE_CONSORTIUM",
        entityId: id,
      }),
    );

    const res = await txActionRoute.POST(
      postJson(`/api/consortia/${id}/tx/refund`, {}),
      params(id, "refund"),
    );
    expect(res.status).toBe(409);
  });
});

describe("POST /api/tx/confirm", () => {
  it("confirm idempotente", async () => {
    const { json } = await createDraft();
    const id = json.data!.id;
    await setContractHash(id);
    await txActionRoute.POST(
      postJson(`/api/consortia/${id}/tx/create`, {}),
      params(id, "create"),
    );
    const storeRow = await consortia.findById(id);
    chain.seedVerified(
      "idem-sig",
      FakeChain.event("CREATE_CONSORTIUM", "idem-sig", {
        consortium: storeRow!.consortiumPda!,
        signer: user1.wallet,
      }),
    );
    const body = {
      signature: "idem-sig",
      kind: "CREATE_CONSORTIUM",
      entityId: id,
    };
    const r1 = await confirmRoute.POST(postJson("/api/tx/confirm", body));
    const r2 = await confirmRoute.POST(postJson("/api/tx/confirm", body));
    expect(r1.status).toBe(200);
    expect(r2.status).toBe(200);
    expect((await r1.json()).data.status).toBe("CONFIRMED");
    expect((await r2.json()).data.status).toBe("ALREADY_CONFIRMED");
  });

  it("confirm mismatch → 422 y tx_log MISMATCH", async () => {
    const { json } = await createDraft();
    const id = json.data!.id;
    await setContractHash(id);
    await txActionRoute.POST(
      postJson(`/api/consortia/${id}/tx/create`, {}),
      params(id, "create"),
    );
    const storeRow = await consortia.findById(id);
    chain.seedVerified(
      "bad-sig",
      FakeChain.event("CREATE_CONSORTIUM", "bad-sig", {
        consortium: "WrongPda111111111111111111111111111111111",
        signer: user1.wallet,
      }),
    );
    const res = await confirmRoute.POST(
      postJson("/api/tx/confirm", {
        signature: "bad-sig",
        kind: "CREATE_CONSORTIUM",
        entityId: id,
      }),
    );
    expect(res.status).toBe(422);
    const log = await consortia.findTxBySignature("bad-sig");
    expect(log?.status).toBe("MISMATCH");
    void storeRow;
  });
});

describe("flujo completo FakeChain", () => {
  it("create → 3× sign-fund → SEALED → outcome → release → CLOSED", async () => {
    const { json } = await createDraft();
    const id = json.data!.id;
    await setContractHash(id);

    setSessionForTests(user1);
    let res = await txActionRoute.POST(
      postJson(`/api/consortia/${id}/tx/create`, {}),
      params(id, "create"),
    );
    expect(res.status).toBe(200);
    const row = await consortia.findById(id);
    const pda = row!.consortiumPda!;

    chain.seedVerified(
      "flow-create",
      FakeChain.event("CREATE_CONSORTIUM", "flow-create", {
        consortium: pda,
        signer: user1.wallet,
      }),
    );
    res = await confirmRoute.POST(
      postJson("/api/tx/confirm", {
        signature: "flow-create",
        kind: "CREATE_CONSORTIUM",
        entityId: id,
      }),
    );
    expect(res.status).toBe(200);
    expect((await consortia.findById(id))!.status).toBe("OPEN");

    const signers = [
      { session: user1, sig: "flow-sign-1" },
      { session: user2, sig: "flow-sign-2" },
      { session: user3, sig: "flow-sign-3" },
    ];
    for (const s of signers) {
      setSessionForTests(s.session);
      res = await txActionRoute.POST(
        postJson(`/api/consortia/${id}/tx/sign-fund`, {}),
        params(id, "sign-fund"),
      );
      expect(res.status).toBe(200);
      chain.seedVerified(
        s.sig,
        FakeChain.event("SIGN_AND_FUND", s.sig, {
          consortium: pda,
          signer: s.session.wallet,
          member: s.session.wallet,
        }),
      );
      res = await confirmRoute.POST(
        postJson("/api/tx/confirm", {
          signature: s.sig,
          kind: "SIGN_AND_FUND",
          entityId: id,
        }),
      );
      expect(res.status).toBe(200);
    }
    expect((await consortia.findById(id))!.status).toBe("SEALED");

    setSessionForTests(user1);
    res = await txActionRoute.POST(
      postJson(`/api/consortia/${id}/tx/outcome`, { awarded: true }),
      params(id, "outcome"),
    );
    expect(res.status).toBe(200);
    chain.seedVerified(
      "flow-outcome",
      FakeChain.event(
        "SET_OUTCOME",
        "flow-outcome",
        { consortium: pda, signer: user1.wallet },
        { awarded: true },
      ),
    );
    res = await confirmRoute.POST(
      postJson("/api/tx/confirm", {
        signature: "flow-outcome",
        kind: "SET_OUTCOME",
        entityId: id,
      }),
    );
    expect(res.status).toBe(200);
    expect((await consortia.findById(id))!.status).toBe("AWARDED");

    res = await txActionRoute.POST(
      postJson(`/api/consortia/${id}/tx/release`, {}),
      params(id, "release"),
    );
    expect(res.status).toBe(200);
    chain.seedVerified(
      "flow-release",
      FakeChain.event("RELEASE_FUND", "flow-release", {
        consortium: pda,
        signer: user1.wallet,
      }),
    );
    res = await confirmRoute.POST(
      postJson("/api/tx/confirm", {
        signature: "flow-release",
        kind: "RELEASE_FUND",
        entityId: id,
      }),
    );
    expect(res.status).toBe(200);
    expect((await consortia.findById(id))!.status).toBe("CLOSED");
  });
});

describe("GET /api/verify/:pda", () => {
  it("sin sesión no expone CUIT completo", async () => {
    const { json } = await createDraft();
    const id = json.data!.id;
    await setContractHash(id);
    await txActionRoute.POST(
      postJson(`/api/consortia/${id}/tx/create`, {}),
      params(id, "create"),
    );
    const row = await consortia.findById(id);
    const pda = row!.consortiumPda!;
    chain.seedVerified(
      "verify-create",
      FakeChain.event("CREATE_CONSORTIUM", "verify-create", {
        consortium: pda,
        signer: user1.wallet,
      }),
    );
    await confirmRoute.POST(
      postJson("/api/tx/confirm", {
        signature: "verify-create",
        kind: "CREATE_CONSORTIUM",
        entityId: id,
      }),
    );

    resetSessionForTests();
    setSessionForTests(null);
    const res = await verifyRoute.GET(
      new Request(`${BASE}/api/verify/${pda}`),
      { params: Promise.resolve({ pda }) },
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    const serialized = JSON.stringify(body);
    expect(serialized).not.toMatch(/20123456786/);
    expect(serialized).not.toMatch(/23111222339/);
    for (const m of body.data.members) {
      expect(m.cuitMasked).toMatch(/X{8}/);
      expect(m).not.toHaveProperty("cuit");
    }
  });
});
