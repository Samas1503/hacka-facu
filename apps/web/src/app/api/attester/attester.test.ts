import { randomBytes } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { resetSessionForTests, setSessionForTests, type Session } from "@hacka/backend/auth/session";
import { FakeAttesterSigner } from "@hacka/backend/chain/attester-signer";
import { FakeChain } from "@hacka/backend/chain/fake";
import { overrideContainer, resetContainer } from "@hacka/backend/container";
import { MemoryAuditLog } from "@hacka/backend/ports/memory/audit";
import { InMemoryAttestationsStore } from "@hacka/backend/ports/memory/attestations";
import { InMemoryCompaniesStore } from "@hacka/backend/ports/memory/companies";
import { InMemoryDocumentsStore } from "@hacka/backend/ports/memory/documents";
import { CryptoService } from "@hacka/backend/services/crypto.service";
import { rootHash } from "@hacka/shared/hashing";
import {
  FakeStorage,
  VALID_CUIT,
  VALID_CUIT_2,
  WALLET,
  fakePdf,
} from "@hacka/backend/testing/fixtures/documents";

import * as companiesRoute from "../companies/route";
import * as companyRoute from "../companies/[id]/route";
import * as documentsRoute from "../companies/[id]/documents/route";
import * as queueRoute from "./queue/route";
import * as approveRoute from "./companies/[id]/approve/route";
import * as rejectRoute from "./companies/[id]/reject/route";
import * as revokeRoute from "./companies/[id]/revoke/route";

vi.mock("next/server", () => ({
  connection: vi.fn(async () => undefined),
}));

const BASE = "http://localhost:3000";
const owner: Session = {
  userId: "11111111-1111-4111-8111-111111111111",
  wallet: WALLET,
  role: "user",
};
const attester: Session = {
  userId: "33333333-3333-4333-8333-333333333333",
  wallet: "AttesterUserWa11et111111111111111111111111",
  role: "attester",
};

let chain: FakeChain;
let docs: InMemoryDocumentsStore;
let companies: InMemoryCompaniesStore;
let attestations: InMemoryAttestationsStore;
let audit: MemoryAuditLog;

beforeEach(() => {
  chain = new FakeChain();
  docs = new InMemoryDocumentsStore();
  companies = new InMemoryCompaniesStore();
  attestations = new InMemoryAttestationsStore();
  audit = new MemoryAuditLog();
  overrideContainer({
    companiesStore: companies,
    documentsStore: docs,
    attestationsStore: attestations,
    auditLog: audit,
    txBuilder: chain,
    chainVerifier: chain,
    chainReader: chain,
    attesterSigner: new FakeAttesterSigner(chain),
    cryptoService: new CryptoService(randomBytes(32).toString("base64")),
    storageService: new FakeStorage(),
    cuitPepper: "pepper-de-test",
  });
  setSessionForTests(owner);
});

afterEach(() => {
  resetContainer();
  resetSessionForTests();
});

const params = (id: string) => ({ params: Promise.resolve({ id }) });

function postJson(url: string, body?: unknown): Request {
  return new Request(`${BASE}${url}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

async function createCompany(isLocalJujuy = true, cuit = VALID_CUIT): Promise<string> {
  setSessionForTests(owner);
  const res = await companiesRoute.POST(
    postJson("/api/companies", {
      legalName: "Metalúrgica Andina SRL",
      cuit,
      rubro: "metalúrgica",
      isLocalJujuy,
      authorityWallet: WALLET,
      consentAt: "2026-06-01T12:00:00Z",
    }),
  );
  expect(res.status).toBe(200);
  return (await res.json()).data.id;
}

async function upload(
  companyId: string,
  docType: string,
  expiresAt = "2099-12-31",
  issuedAt = "2020-01-01",
): Promise<string> {
  setSessionForTests(owner);
  const form = new FormData();
  form.set(
    "file",
    new File([fakePdf(`${docType}-${expiresAt}`) as Uint8Array<ArrayBuffer>], "d.pdf", {
      type: "application/pdf",
    }),
  );
  form.set("docType", docType);
  form.set("issuedAt", issuedAt);
  form.set("expiresAt", expiresAt);
  form.set("consent", "true");
  const res = await documentsRoute.POST(
    new Request(`${BASE}/api/companies/${companyId}/documents`, {
      method: "POST",
      body: form,
    }),
    params(companyId),
  );
  expect(res.status).toBe(200);
  return (await res.json()).data.id;
}

async function readyCompany(isLocal = true): Promise<string> {
  const id = await createCompany(isLocal);
  await upload(id, "AFIP_LIBRE_DEUDA", "2099-06-30");
  await upload(id, "ART", "2099-03-31");
  if (isLocal) await upload(id, "REG_290", "2099-12-31");
  return id;
}

function approve(id: string) {
  setSessionForTests(attester);
  return approveRoute.POST(postJson(`/api/attester/companies/${id}/approve`), params(id));
}

function revoke(id: string, reason = "Documentación adulterada") {
  setSessionForTests(attester);
  return revokeRoute.POST(
    postJson(`/api/attester/companies/${id}/revoke`, { reason }),
    params(id),
  );
}

describe("/api/attester", () => {
  it("no attester → 403 en cola, approve, reject y revoke; sin sesión → 401", async () => {
    const id = await readyCompany();
    setSessionForTests(owner);
    expect((await queueRoute.GET(new Request(`${BASE}/api/attester/queue`))).status).toBe(403);
    expect(
      (await approveRoute.POST(postJson(`/api/attester/companies/${id}/approve`), params(id)))
        .status,
    ).toBe(403);
    expect(
      (
        await rejectRoute.POST(
          postJson(`/api/attester/companies/${id}/reject`, { reason: "x" }),
          params(id),
        )
      ).status,
    ).toBe(403);
    expect(
      (
        await revokeRoute.POST(
          postJson(`/api/attester/companies/${id}/revoke`, { reason: "x" }),
          params(id),
        )
      ).status,
    ).toBe(403);
    setSessionForTests(null);
    expect((await queueRoute.GET(new Request(`${BASE}/api/attester/queue`))).status).toBe(401);
    expect((await companies.findById(id))?.status).toBe("PENDING_VERIFICATION");
  });

  it("GET queue: empresas pendientes con documentos y revisión, CUIT enmascarado", async () => {
    const id = await createCompany(true);
    await upload(id, "ART");
    setSessionForTests(attester);
    const res = await queueRoute.GET(new Request(`${BASE}/api/attester/queue`));
    expect(res.status).toBe(200);
    const text = await res.text();
    expect(text).not.toContain(VALID_CUIT);
    const { data } = JSON.parse(text);
    expect(data.items).toHaveLength(1);
    const item = data.items[0];
    expect(item.companyId).toBe(id);
    expect(item.cuitMasked).toBe("20-XXXXXXXX-6");
    expect(item.documentsPending).toBe(1);
    expect(item.missingRequired).toEqual(["AFIP_LIBRE_DEUDA", "REG_290"]);
    expect(item.documents).toHaveLength(1);
    expect(item.documents[0].review).toBe("PENDING");
    expect(item.documents[0].blobPath).toBeUndefined();
    expect(item.documents[0].iv).toBeUndefined();
  });

  it("approve feliz: VERIFIED, attestation ACTIVE con rootHash correcto, docs aprobados", async () => {
    const id = await readyCompany(true);
    const res = await approve(id);
    expect(res.status).toBe(200);
    const { data } = await res.json();

    const all = await docs.listByCompany(id);
    expect(all.every((d) => d.review === "APPROVED")).toBe(true);
    expect(all.every((d) => d.reviewedBy === attester.userId)).toBe(true);
    const expectedRoot = await rootHash(
      all.map((d) => ({ docType: d.docType, id: d.id, saltedHash: d.saltedHash })),
    );

    expect(data.status).toBe("VERIFIED");
    expect(data.rootHash).toBe(expectedRoot);
    // Vencimiento más próximo entre los obligatorios (ART).
    expect(data.expiresAt).toBe("2099-03-31T23:59:59.000Z");
    expect(data.attestationPda).toBe(await chain.attestationPda(WALLET));
    expect(data.txSignature.length).toBeGreaterThan(80);

    expect((await companies.findById(id))?.status).toBe("VERIFIED");
    const active = await attestations.findActiveByCompany(id);
    expect(active).toMatchObject({
      status: "ACTIVE",
      rootHash: expectedRoot,
      isLocal: true,
      attestationPda: data.attestationPda,
      txSignature: data.txSignature,
      issuerWallet: new FakeAttesterSigner().publicKey(),
    });

    const onchain = await chain.getAttestation(WALLET);
    expect(onchain?.rootHash).toBe(expectedRoot);
    expect(audit.events.map((e) => e.action)).toContain("ATTESTATION_APPROVE");

    // GET /api/companies/:id devuelve la attestation activa.
    setSessionForTests(owner);
    const profile = (
      await (await companyRoute.GET(new Request(`${BASE}/api/companies/${id}`), params(id))).json()
    ).data;
    expect(profile.status).toBe("VERIFIED");
    expect(profile.rootHash).toBe(expectedRoot);
    expect(profile.attestation).toEqual({
      status: "ACTIVE",
      expiresAt: "2099-03-31T23:59:59.000Z",
      isLocal: true,
      attestationPda: data.attestationPda,
    });
  });

  it("empresa no local no necesita REG_290", async () => {
    const id = await readyCompany(false);
    const res = await approve(id);
    expect(res.status).toBe(200);
    expect((await attestations.findActiveByCompany(id))?.isLocal).toBe(false);
  });

  it("falta doc obligatorio → 400 VALIDATION con el detalle", async () => {
    const id = await createCompany(false);
    await upload(id, "ART");
    const res = await approve(id);
    expect(res.status).toBe(400);
    const { error } = await res.json();
    expect(error.code).toBe("VALIDATION");
    expect(error.details.missing).toEqual(["AFIP_LIBRE_DEUDA"]);
    expect(await attestations.listByCompany(id)).toHaveLength(0);
    expect((await companies.findById(id))?.status).toBe("PENDING_VERIFICATION");
  });

  it("empresa local sin REG_290 → 400", async () => {
    const id = await createCompany(true);
    await upload(id, "AFIP_LIBRE_DEUDA");
    await upload(id, "ART");
    const res = await approve(id);
    expect(res.status).toBe(400);
    expect((await res.json()).error.details.missing).toEqual(["REG_290"]);
  });

  it("doc obligatorio vencido → 400 con expired", async () => {
    const id = await createCompany(false);
    await upload(id, "AFIP_LIBRE_DEUDA");
    await upload(id, "ART", "2021-01-01");
    const res = await approve(id);
    expect(res.status).toBe(400);
    const { error } = await res.json();
    expect(error.details).toEqual({ missing: ["ART"], expired: ["ART"] });
    expect((await docs.listByCompany(id)).every((d) => d.review === "PENDING")).toBe(true);
  });

  it("doc obligatorio rechazado no cuenta", async () => {
    const id = await readyCompany(false);
    const art = (await docs.listByCompany(id)).find((d) => d.docType === "ART")!;
    await docs.updateReview(art.id, { review: "REJECTED" });
    const res = await approve(id);
    expect(res.status).toBe(400);
    expect((await res.json()).error.details.missing).toEqual(["ART"]);
  });

  it("re-approve: refresh, supersede la anterior y queda una sola ACTIVE", async () => {
    const id = await readyCompany(true);
    const first = (await (await approve(id)).json()).data;
    await upload(id, "ISO", "2099-01-01");
    const res = await approve(id);
    expect(res.status).toBe(200);
    const second = (await res.json()).data;
    expect(second.rootHash).not.toBe(first.rootHash);
    expect(second.txSignature).not.toBe(first.txSignature);

    const list = await attestations.listByCompany(id);
    expect(list.map((a) => a.status)).toEqual(["SUPERSEDED", "ACTIVE"]);
    expect((await attestations.findActiveByCompany(id))?.rootHash).toBe(second.rootHash);
    expect(audit.events.map((e) => e.action)).toContain("ATTESTATION_REFRESH");
  });

  it("verify falla → 422 CHAIN_MISMATCH y no queda nada guardado", async () => {
    const id = await readyCompany(true);
    chain.failVerify();
    const res = await approve(id);
    expect(res.status).toBe(422);
    expect((await res.json()).error.code).toBe("CHAIN_MISMATCH");
    expect(await attestations.listByCompany(id)).toHaveLength(0);
    expect((await companies.findById(id))?.status).toBe("PENDING_VERIFICATION");
    expect((await docs.listByCompany(id)).every((d) => d.review === "PENDING")).toBe(true);
    expect(audit.events.map((e) => e.action)).not.toContain("ATTESTATION_APPROVE");
  });

  it("revoke: tx revoke + REVOKED en attestation y empresa", async () => {
    const id = await readyCompany(true);
    await approve(id);
    const res = await revoke(id);
    expect(res.status).toBe(200);
    const { data } = await res.json();
    expect(data.status).toBe("REVOKED");
    expect(typeof data.txSignature).toBe("string");

    expect((await companies.findById(id))?.status).toBe("REVOKED");
    expect(await attestations.findActiveByCompany(id)).toBeNull();
    const [a] = await attestations.listByCompany(id);
    expect(a.status).toBe("REVOKED");
    expect(a.revokedReason).toBe("Documentación adulterada");
    expect((await chain.getAttestation(WALLET))?.revoked).toBe(true);

    // Perfil muestra la última attestation (revocada).
    setSessionForTests(owner);
    const profile = (
      await (await companyRoute.GET(new Request(`${BASE}/api/companies/${id}`), params(id))).json()
    ).data;
    expect(profile.attestation.status).toBe("REVOKED");

    // Sin attestation activa → 409.
    expect((await revoke(id)).status).toBe(409);
  });

  it("revoke con verify fallido → 422 y la attestation sigue ACTIVE", async () => {
    const id = await readyCompany(true);
    await approve(id);
    chain.failVerify();
    const res = await revoke(id);
    expect(res.status).toBe(422);
    expect((await attestations.findActiveByCompany(id))?.status).toBe("ACTIVE");
    expect((await companies.findById(id))?.status).toBe("VERIFIED");
  });

  it("reject: REJECTED con motivo; body inválido → 400; ya no pendiente → 409", async () => {
    const id = await createCompany(true);
    setSessionForTests(attester);
    const bad = await rejectRoute.POST(
      postJson(`/api/attester/companies/${id}/reject`, {}),
      params(id),
    );
    expect(bad.status).toBe(400);

    const res = await rejectRoute.POST(
      postJson(`/api/attester/companies/${id}/reject`, { reason: "CUIT no coincide" }),
      params(id),
    );
    expect(res.status).toBe(200);
    expect((await res.json()).data).toEqual({
      companyId: id,
      status: "REJECTED",
      reason: "CUIT no coincide",
    });
    expect((await companies.findById(id))?.status).toBe("REJECTED");
    expect(audit.events.find((e) => e.action === "ATTESTATION_REJECT")?.metadata).toEqual({
      reason: "CUIT no coincide",
    });

    const again = await rejectRoute.POST(
      postJson(`/api/attester/companies/${id}/reject`, { reason: "x" }),
      params(id),
    );
    expect(again.status).toBe(409);

    const queue = (await (await queueRoute.GET(new Request(`${BASE}/api/attester/queue`))).json())
      .data;
    expect(queue.items).toHaveLength(0);
  });

  it("empresa inexistente → 404; id inválido → 400", async () => {
    expect((await approve(crypto.randomUUID())).status).toBe(404);
    expect((await approve("nope")).status).toBe(400);
  });

  it("expireStale marca EXPIRED las vencidas", async () => {
    const { AttestationService } = await import("@hacka/backend/services/attestation.service");
    const id = await readyCompany(false);
    await approve(id);
    const later = new AttestationService({
      attestations,
      companies,
      documents: docs,
      documentService: { currentRootHash: async () => null },
      txBuilder: chain,
      verifier: chain,
      signer: new FakeAttesterSigner(chain),
      audit,
      now: () => new Date("2100-01-01T00:00:00Z"),
    });
    expect(await later.expireStale()).toBe(1);
    expect((await attestations.listByCompany(id))[0].status).toBe("EXPIRED");
  });

  it("segunda empresa no se ve afectada", async () => {
    const a = await readyCompany(false);
    const b = await createCompany(false, VALID_CUIT_2);
    await approve(a);
    expect((await companies.findById(b))?.status).toBe("PENDING_VERIFICATION");
  });
});
