import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  resetSessionForTests,
  setSessionForTests,
  type Session,
} from "@hacka/backend/auth/session";
import { FakeChain } from "@hacka/backend/chain/fake";
import { FALLBACK_MODEL, PROMPT_VERSION } from "@hacka/backend/ai/ai.service";
import { deterministicFill } from "@hacka/backend/ai/ai.service";
import {
  overrideContainer,
  resetContainer,
  getConsortiaStore,
  getContractsStore,
} from "@hacka/backend/container";
import { DEMO_VOICE_SUMMARY_PATH } from "@hacka/backend/integrations/elevenlabs";
import { InMemoryCompaniesStore } from "@hacka/backend/ports/memory/companies";
import { InMemoryConsortiaStore } from "@hacka/backend/ports/memory/consortia";
import { InMemoryContractsStore } from "@hacka/backend/ports/memory/contracts";
import {
  MemoryAttestationsReader,
  MemoryTendersReader,
} from "@hacka/backend/services/consortium.deps";
import type { ContractData } from "@hacka/backend/contract/contract-template";
import { PdfService } from "@hacka/backend/pdf/pdf.service";
import { contractHash } from "@hacka/shared/hashing";
import { maskCuit } from "@hacka/shared/cuit";

import * as consortiaRoute from "../../route";
import * as generateRoute from "./generate/route";
import * as contractRoute from "./route";
import * as approveRoute from "./approve/route";
import * as pdfRoute from "./[version]/pdf/route";
import * as voiceRoute from "../voice-summary/route";
import * as txActionRoute from "../tx/[action]/route";
import * as consortiumRoute from "../route";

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
const CUITS = ["20123456786", "23111222339", "30707070701"] as const;

let companies: InMemoryCompaniesStore;
let consortia: InMemoryConsortiaStore;
let contracts: InMemoryContractsStore;
let attestations: MemoryAttestationsReader;
let tenders: MemoryTendersReader;
let chain: FakeChain;
let companyIds: string[];
let blobStore: Map<string, Uint8Array>;

function daysFromNow(days: number): string {
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
}

function postJson(url: string, body: unknown = {}, method = "POST"): Request {
  return new Request(`${BASE}${url}`, {
    method,
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

function params(
  id: string,
  extra?: Record<string, string>,
): { params: Promise<Record<string, string>> } {
  return { params: Promise.resolve({ id, ...extra }) };
}

async function seedCompanies(): Promise<string[]> {
  const specs = [
    { legalName: "Local A", cuit: CUITS[0], wallet: W1, userId: user1.userId },
    { legalName: "Local B", cuit: CUITS[1], wallet: W2, userId: user2.userId },
    { legalName: "Local C", cuit: CUITS[2], wallet: W3, userId: user3.userId },
  ];
  const ids: string[] = [];
  for (const s of specs) {
    const c = await companies.create({
      legalName: s.legalName,
      cuit: s.cuit,
      cuitCommitment: "a".repeat(64),
      rubro: "logística",
      isLocalJujuy: true,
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
      isLocal: true,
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

function draftBody() {
  return {
    name: "Consorcio Demo",
    tenderId: TENDER_ID,
    members: [
      { companyId: companyIds[0], shareBps: 4000, fundAmount: "1000000" },
      { companyId: companyIds[1], shareBps: 3500, fundAmount: "2000000" },
      { companyId: companyIds[2], shareBps: 2500, fundAmount: "1500000" },
    ],
    representativeCompanyId: companyIds[0],
    deadlineAt: daysFromNow(15),
  };
}

async function createDraft(): Promise<string> {
  setSessionForTests(user1);
  const res = await consortiaRoute.POST(
    postJson("/api/consortia", draftBody()),
  );
  const json = await res.json();
  expect(res.status).toBe(200);
  return json.data.id as string;
}

beforeEach(async () => {
  companies = new InMemoryCompaniesStore();
  consortia = new InMemoryConsortiaStore();
  contracts = new InMemoryContractsStore();
  attestations = new MemoryAttestationsReader();
  tenders = new MemoryTendersReader();
  chain = new FakeChain();
  blobStore = new Map();

  tenders.seed({
    id: TENDER_ID,
    title: "Pliego demo",
    requiredLocalBps: 3000,
    requirements: {
      title: "Pliego demo",
      miningCompany: "Minera Andina",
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
    contractAi: {
      async fillContract(data: ContractData) {
        return {
          result: deterministicFill(data),
          model: FALLBACK_MODEL,
          promptVersion: PROMPT_VERSION,
        };
      },
    },
    storageService: {
      async putPrivate(path: string, bytes: Uint8Array) {
        blobStore.set(path, bytes);
      },
      async get(path: string) {
        const b = blobStore.get(path);
        if (!b) throw new Error("not found");
        return b;
      },
      async delete(path: string) {
        blobStore.delete(path);
      },
    },
    elevenLabs: {
      isConfigured: () => false,
      tts: async () => {
        throw new Error("no tts");
      },
    } as never,
  });

  companyIds = await seedCompanies();
  setSessionForTests(user1);
});

afterEach(() => {
  resetContainer();
  resetSessionForTests();
});

describe("contrato Art. 1464", () => {
  it("generar → PDF determinista (mismo input → mismo hash) y CUIT enmascarado", async () => {
    const id = await createDraft();
    setSessionForTests(user1);
    const res1 = await generateRoute.POST(
      postJson(`/api/consortia/${id}/contract/generate`),
      params(id),
    );
    expect(res1.status).toBe(200);
    const body1 = await res1.json();
    const hash1 = body1.data.sha256 as string;
    expect(hash1).toMatch(/^[0-9a-f]{64}$/);

    const draft = await getContractsStore().findDraft(id, 1);
    expect(draft?.contentMd).toContain(maskCuit(CUITS[0]));
    expect(draft?.contentMd).not.toContain(CUITS[0]);

    // Regenerar invalida y crea v2; mismo contenido → mismo PDF hash.
    const res2 = await generateRoute.POST(
      postJson(`/api/consortia/${id}/contract/generate`),
      params(id),
    );
    expect(res2.status).toBe(200);
    const body2 = await res2.json();
    expect(body2.data.version).toBe(2);
    expect(body2.data.sha256).toBe(hash1);

    const pdfBytes = blobStore.get(`contracts/${id}/v1.pdf`)!;
    expect(await contractHash(pdfBytes)).toBe(hash1);
    // Determinismo del PdfService
    const again = await new PdfService().render(draft!.contentMd);
    expect(await contractHash(again)).toBe(hash1);
  });

  it("no miembro → 403", async () => {
    const id = await createDraft();
    setSessionForTests(stranger);
    const res = await generateRoute.POST(
      postJson(`/api/consortia/${id}/contract/generate`),
      params(id),
    );
    expect(res.status).toBe(403);
  });

  it("consorcio fuera de DRAFT → 409", async () => {
    const id = await createDraft();
    await consortia.setStatus(id, "OPEN");
    setSessionForTests(user1);
    const res = await generateRoute.POST(
      postJson(`/api/consortia/${id}/contract/generate`),
      params(id),
    );
    expect(res.status).toBe(409);
  });

  it("aprobación parcial no congela; total congela y setea contract_hash", async () => {
    const id = await createDraft();
    setSessionForTests(user1);
    const gen = await generateRoute.POST(
      postJson(`/api/consortia/${id}/contract/generate`),
      params(id),
    );
    const { version, sha256 } = (await gen.json()).data;

    setSessionForTests(user1);
    const a1 = await approveRoute.POST(
      postJson(`/api/consortia/${id}/contract/approve`, { version }),
      params(id),
    );
    expect(a1.status).toBe(200);
    const b1 = await a1.json();
    expect(b1.data.frozen).toBe(false);
    expect(b1.data.pendingCompanyIds).toHaveLength(2);

    const row = await getConsortiaStore().findById(id);
    expect(row?.contractHash).toBeNull();

    setSessionForTests(user2);
    await approveRoute.POST(
      postJson(`/api/consortia/${id}/contract/approve`, { version }),
      params(id),
    );
    setSessionForTests(user3);
    const a3 = await approveRoute.POST(
      postJson(`/api/consortia/${id}/contract/approve`, { version }),
      params(id),
    );
    const b3 = await a3.json();
    expect(b3.data.frozen).toBe(true);
    expect(b3.data.contractHash).toBe(sha256);
    expect(b3.data.pendingCompanyIds).toHaveLength(0);

    const frozen = await getConsortiaStore().findById(id);
    expect(frozen?.contractHash).toBe(sha256);
    expect(frozen?.contractDraftId).toBeTruthy();

    const getRes = await contractRoute.GET(
      new Request(`${BASE}/api/consortia/${id}/contract`),
      params(id),
    );
    const getBody = await getRes.json();
    expect(getBody.data.versions[0].frozen).toBe(true);

    const pdfRes = await pdfRoute.GET(
      new Request(`${BASE}/api/consortia/${id}/contract/${version}/pdf`),
      params(id, { version: String(version) }),
    );
    expect(pdfRes.status).toBe(200);
    expect(pdfRes.headers.get("content-type")).toBe("application/pdf");
  });

  it("nueva versión invalida aprobaciones", async () => {
    const id = await createDraft();
    setSessionForTests(user1);
    await generateRoute.POST(
      postJson(`/api/consortia/${id}/contract/generate`),
      params(id),
    );
    await approveRoute.POST(
      postJson(`/api/consortia/${id}/contract/approve`, { version: 1 }),
      params(id),
    );
    const approvalsBefore = await getContractsStore().listApprovals(
      (await getContractsStore().findDraft(id, 1))!.id,
    );
    expect(approvalsBefore).toHaveLength(1);

    await generateRoute.POST(
      postJson(`/api/consortia/${id}/contract/generate`),
      params(id),
    );
    const approvalsAfter = await getContractsStore().listApprovals(
      (await getContractsStore().findDraft(id, 1))!.id,
    );
    expect(approvalsAfter).toHaveLength(0);
  });

  it("update del consorcio invalida el contrato", async () => {
    const id = await createDraft();
    setSessionForTests(user1);
    const gen = await generateRoute.POST(
      postJson(`/api/consortia/${id}/contract/generate`),
      params(id),
    );
    const { version } = (await gen.json()).data;
    for (const u of [user1, user2, user3]) {
      setSessionForTests(u);
      await approveRoute.POST(
        postJson(`/api/consortia/${id}/contract/approve`, { version }),
        params(id),
      );
    }
    expect((await getConsortiaStore().findById(id))?.contractHash).toBeTruthy();

    setSessionForTests(user1);
    const patch = await consortiumRoute.PATCH(
      postJson(
        `/api/consortia/${id}`,
        {
          members: [
            { companyId: companyIds[0], shareBps: 5000, fundAmount: "1000000" },
            { companyId: companyIds[1], shareBps: 3000, fundAmount: "2000000" },
            { companyId: companyIds[2], shareBps: 2000, fundAmount: "1500000" },
          ],
        },
        "PATCH",
      ),
      params(id),
    );
    expect(patch.status).toBe(200);
    const after = await getConsortiaStore().findById(id);
    expect(after?.contractHash).toBeNull();
    expect(after?.contractDraftId).toBeNull();
  });

  it("prepareTx('create') sin contrato congelado → 409; con contrato → OK", async () => {
    const id = await createDraft();
    setSessionForTests(user1);
    const noContract = await txActionRoute.POST(
      postJson(`/api/consortia/${id}/tx/create`, {}),
      params(id, { action: "create" }),
    );
    expect(noContract.status).toBe(409);

    const gen = await generateRoute.POST(
      postJson(`/api/consortia/${id}/contract/generate`),
      params(id),
    );
    const { version } = (await gen.json()).data;
    for (const u of [user1, user2, user3]) {
      setSessionForTests(u);
      await approveRoute.POST(
        postJson(`/api/consortia/${id}/contract/approve`, { version }),
        params(id),
      );
    }

    setSessionForTests(user1);
    const ok = await txActionRoute.POST(
      postJson(`/api/consortia/${id}/tx/create`, {}),
      params(id, { action: "create" }),
    );
    expect(ok.status).toBe(200);
  });

  it("voz con fallback cuando ElevenLabs no está configurado", async () => {
    const id = await createDraft();
    setSessionForTests(user1);
    const gen = await generateRoute.POST(
      postJson(`/api/consortia/${id}/contract/generate`),
      params(id),
    );
    const { version } = (await gen.json()).data;
    for (const u of [user1, user2, user3]) {
      setSessionForTests(u);
      await approveRoute.POST(
        postJson(`/api/consortia/${id}/contract/approve`, { version }),
        params(id),
      );
    }

    setSessionForTests(user1);
    const voice = await voiceRoute.POST(
      postJson(`/api/consortia/${id}/voice-summary`),
      params(id),
    );
    expect(voice.status).toBe(200);
    const body = await voice.json();
    expect(body.data).toEqual({
      url: DEMO_VOICE_SUMMARY_PATH,
      fallback: true,
    });
  });
});
