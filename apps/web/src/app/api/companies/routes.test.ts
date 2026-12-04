import { randomBytes } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { resetSessionForTests, setSessionForTests, type Session } from "@hacka/backend/auth/session";
import {
  overrideContainer,
  resetContainer,
} from "@hacka/backend/container";
import { InMemoryAttestationsStore } from "@hacka/backend/ports/memory/attestations";
import { InMemoryCompaniesStore } from "@hacka/backend/ports/memory/companies";
import { InMemoryDocumentsStore } from "@hacka/backend/ports/memory/documents";
import { CryptoService } from "@hacka/backend/services/crypto.service";
import { MAX_DOCUMENT_BYTES } from "@hacka/shared/api/documents";
import { rootHash } from "@hacka/shared/hashing";
import {
  FakeStorage,
  VALID_CUIT,
  VALID_CUIT_2,
  WALLET,
  containsBytes,
  fakePdf,
} from "@hacka/backend/testing/fixtures/documents";

import * as companiesRoute from "./route";
import * as companyRoute from "./[id]/route";
import * as documentsRoute from "./[id]/documents/route";
import * as downloadRoute from "../documents/[id]/download/route";

vi.mock("next/server", () => ({
  connection: vi.fn(async () => undefined),
}));

const BASE = "http://localhost:3000";
const owner: Session = {
  userId: "11111111-1111-4111-8111-111111111111",
  wallet: WALLET,
  role: "user",
};
const stranger: Session = {
  userId: "22222222-2222-4222-8222-222222222222",
  wallet: WALLET,
  role: "user",
};
const attester: Session = {
  userId: "33333333-3333-4333-8333-333333333333",
  wallet: WALLET,
  role: "attester",
};

let storage: FakeStorage;
let docsStore: InMemoryDocumentsStore;
let attestationsStore: InMemoryAttestationsStore;

beforeEach(() => {
  storage = new FakeStorage();
  docsStore = new InMemoryDocumentsStore();
  attestationsStore = new InMemoryAttestationsStore();
  overrideContainer({
    companiesStore: new InMemoryCompaniesStore(),
    documentsStore: docsStore,
    attestationsStore,
    cryptoService: new CryptoService(randomBytes(32).toString("base64")),
    storageService: storage,
    cuitPepper: "pepper-de-test",
  });
  setSessionForTests(owner);
});

afterEach(() => {
  resetContainer();
  resetSessionForTests();
});

const params = (id: string) => ({ params: Promise.resolve({ id }) });

const createBody = {
  legalName: "Metalúrgica Andina SRL",
  cuit: VALID_CUIT,
  rubro: "metalúrgica",
  isLocalJujuy: true,
  authorityWallet: WALLET,
  consentAt: "2026-06-01T12:00:00Z",
};

function postJson(url: string, body: unknown, method = "POST"): Request {
  return new Request(`${BASE}${url}`, {
    method,
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

async function createCompany(): Promise<string> {
  const res = await companiesRoute.POST(postJson("/api/companies", createBody));
  expect(res.status).toBe(200);
  return (await res.json()).data.id;
}

function uploadForm(
  overrides: Partial<Record<"docType" | "issuedAt" | "expiresAt" | "consent", string | null>> = {},
  file: Uint8Array | null = fakePdf(),
): FormData {
  const form = new FormData();
  if (file) {
    form.set(
      "file",
      new File([file as Uint8Array<ArrayBuffer>], "art.pdf", { type: "application/pdf" }),
    );
  }
  const fields = {
    docType: "ART",
    issuedAt: "2026-01-01",
    expiresAt: "2099-12-31",
    consent: "true",
    ...overrides,
  };
  for (const [k, v] of Object.entries(fields)) {
    if (v !== null) form.set(k, v);
  }
  return form;
}

function upload(companyId: string, form: FormData) {
  return documentsRoute.POST(
    new Request(`${BASE}/api/companies/${companyId}/documents`, {
      method: "POST",
      body: form,
    }),
    params(companyId),
  );
}

describe("/api/companies", () => {
  it("sin sesión → 401", async () => {
    setSessionForTests(null);
    const res = await companiesRoute.GET(new Request(`${BASE}/api/companies`));
    expect(res.status).toBe(401);
  });

  it("POST crea la empresa; CUIT inválido → 400; duplicado → 409", async () => {
    const res = await companiesRoute.POST(postJson("/api/companies", createBody));
    expect(res.status).toBe(200);
    const { data } = await res.json();
    expect(data.status).toBe("PENDING_VERIFICATION");
    expect(data.cuitMasked).toBe("20-XXXXXXXX-6");

    const bad = await companiesRoute.POST(
      postJson("/api/companies", { ...createBody, cuit: "20123456785" }),
    );
    expect(bad.status).toBe(400);
    expect((await bad.json()).error.code).toBe("VALIDATION");

    const dup = await companiesRoute.POST(postJson("/api/companies", createBody));
    expect(dup.status).toBe(409);
    expect((await dup.json()).error.code).toBe("CONFLICT");
  });

  it("GET lista con filtros y CUIT enmascarado", async () => {
    await createCompany();
    const res = await companiesRoute.GET(
      new Request(`${BASE}/api/companies?local=true&q=andina&limit=10`),
    );
    expect(res.status).toBe(200);
    const { data } = await res.json();
    expect(data.items).toHaveLength(1);
    expect(data.items[0].cuit).toBeUndefined();
    expect(data.nextCursor).toBeNull();

    const none = await companiesRoute.GET(new Request(`${BASE}/api/companies?verified=true`));
    expect((await none.json()).data.items).toHaveLength(0);
  });

  it("GET lista expone el estado de la attestation (null si no tiene)", async () => {
    const id = await createCompany();
    const expiresAt = new Date("2027-06-01T12:00:00.000Z");
    await attestationsStore.create({
      companyId: id,
      attestationPda: "AttPda111111111111111111111111111111111111",
      rootHash: "ab".repeat(32),
      isLocal: true,
      issuedAt: new Date("2026-06-01T12:00:00.000Z"),
      expiresAt,
      issuerWallet: WALLET,
      txSignature: null,
    });

    const res = await companiesRoute.GET(new Request(`${BASE}/api/companies`));
    expect(res.status).toBe(200);
    const { data } = await res.json();
    expect(data.items).toHaveLength(1);
    expect(data.items[0].attestation).toMatchObject({
      status: "ACTIVE",
      isLocal: true,
      expiresAt: expiresAt.toISOString(),
    });

    // Sin attestation persistida, el campo queda en null (no undefined).
    const other = await companiesRoute.POST(
      postJson("/api/companies", {
        ...createBody,
        cuit: VALID_CUIT_2,
        legalName: "Sin Attestation SA",
      }),
    );
    expect(other.status).toBe(200);
    const again = await companiesRoute.GET(new Request(`${BASE}/api/companies`));
    const items = (await again.json()).data.items as Array<{
      legalName: string;
      attestation: unknown;
    }>;
    const sinAttestation = items.find((c) => c.legalName === "Sin Attestation SA");
    expect(sinAttestation?.attestation).toBeNull();
  });

  it("GET /:id: CUIT completo para el miembro, enmascarado para no miembros", async () => {
    const id = await createCompany();

    const mine = await companyRoute.GET(new Request(`${BASE}/api/companies/${id}`), params(id));
    const mineData = (await mine.json()).data;
    expect(mineData.cuit).toBe(VALID_CUIT);
    expect(mineData.rootHash).toBeNull();

    setSessionForTests(stranger);
    const res = await companyRoute.GET(new Request(`${BASE}/api/companies/${id}`), params(id));
    expect(res.status).toBe(200);
    const text = await res.text();
    expect(text).not.toContain(VALID_CUIT);
    expect(JSON.parse(text).data.cuitMasked).toBe("20-XXXXXXXX-6");

    const missing = await companyRoute.GET(
      new Request(`${BASE}/api/companies/x`),
      params(crypto.randomUUID()),
    );
    expect(missing.status).toBe(404);
    const invalid = await companyRoute.GET(new Request(`${BASE}/api/companies/x`), params("x"));
    expect(invalid.status).toBe(400);
  });

  it("PATCH: miembro edita; no miembro → 403; CUIT/estado → 400", async () => {
    const id = await createCompany();
    const ok = await companyRoute.PATCH(
      postJson(`/api/companies/${id}`, { rubro: "vial" }, "PATCH"),
      params(id),
    );
    expect(ok.status).toBe(200);
    expect((await ok.json()).data.rubro).toBe("vial");

    const cuit = await companyRoute.PATCH(
      postJson(`/api/companies/${id}`, { cuit: "23111222339" }, "PATCH"),
      params(id),
    );
    expect(cuit.status).toBe(400);
    const status = await companyRoute.PATCH(
      postJson(`/api/companies/${id}`, { status: "VERIFIED" }, "PATCH"),
      params(id),
    );
    expect(status.status).toBe(400);

    setSessionForTests(stranger);
    const forbidden = await companyRoute.PATCH(
      postJson(`/api/companies/${id}`, { rubro: "x" }, "PATCH"),
      params(id),
    );
    expect(forbidden.status).toBe(403);
  });
});

describe("/api/companies/:id/documents + /api/documents/:id/download", () => {
  it("upload OK: Blob cifrado, list sin secretos, download == original", async () => {
    const id = await createCompany();
    const plain = fakePdf();

    const res = await upload(id, uploadForm({}, plain));
    expect(res.status).toBe(200);
    const doc = (await res.json()).data;
    expect(doc.review).toBe("PENDING");
    expect(doc.sizeBytes).toBe(plain.length);

    expect(storage.blobs.size).toBe(1);
    const [[path, blob]] = [...storage.blobs.entries()];
    expect(path).toMatch(new RegExp(`^docs/${id}/[0-9a-f-]{36}\\.bin$`));
    expect(containsBytes(blob.bytes, plain)).toBe(false);

    const list = await documentsRoute.GET(
      new Request(`${BASE}/api/companies/${id}/documents`),
      params(id),
    );
    expect(list.status).toBe(200);
    const listText = await list.text();
    for (const secret of ["iv", "authTag", "blobPath", "salt"]) {
      expect(listText).not.toContain(`"${secret}"`);
    }
    expect(JSON.parse(listText).data.items).toHaveLength(1);

    const dl = await downloadRoute.GET(
      new Request(`${BASE}/api/documents/${doc.id}/download`),
      params(doc.id),
    );
    expect(dl.status).toBe(200);
    expect(dl.headers.get("content-type")).toBe("application/pdf");
    expect(dl.headers.get("content-disposition")).toMatch(/^attachment; filename=".+\.pdf"$/);
    expect(dl.headers.get("cache-control")).toBe("no-store");
    expect(new Uint8Array(await dl.arrayBuffer())).toEqual(plain);
  });

  it("no-PDF, > 4 MB, sin consentimiento, sin archivo o campos inválidos → 400", async () => {
    const id = await createCompany();

    const notPdf = await upload(id, uploadForm({}, new TextEncoder().encode("hola mundo")));
    expect(notPdf.status).toBe(400);

    const big = new Uint8Array(MAX_DOCUMENT_BYTES + 1);
    big.set(new TextEncoder().encode("%PDF-1.7"));
    const tooBig = await upload(id, uploadForm({}, big));
    expect(tooBig.status).toBe(400);

    const noConsent = await upload(id, uploadForm({ consent: null }));
    expect(noConsent.status).toBe(400);
    const falseConsent = await upload(id, uploadForm({ consent: "false" }));
    expect(falseConsent.status).toBe(400);

    const noFile = await upload(id, uploadForm({}, null));
    expect(noFile.status).toBe(400);

    const badType = await upload(id, uploadForm({ docType: "CUALQUIERA" }));
    expect(badType.status).toBe(400);

    const notMultipart = await documentsRoute.POST(
      postJson(`/api/companies/${id}/documents`, { docType: "ART" }),
      params(id),
    );
    expect(notMultipart.status).toBe(400);

    expect(storage.blobs.size).toBe(0);
  });

  it("no miembro no puede subir, listar ni descargar → 403; attester sí lista y descarga", async () => {
    const id = await createCompany();
    const plain = fakePdf("para-el-attester");
    const doc = (await (await upload(id, uploadForm({}, plain))).json()).data;

    setSessionForTests(stranger);
    expect((await upload(id, uploadForm())).status).toBe(403);
    expect(
      (
        await documentsRoute.GET(
          new Request(`${BASE}/api/companies/${id}/documents`),
          params(id),
        )
      ).status,
    ).toBe(403);
    expect(
      (
        await downloadRoute.GET(
          new Request(`${BASE}/api/documents/${doc.id}/download`),
          params(doc.id),
        )
      ).status,
    ).toBe(403);

    setSessionForTests(attester);
    const list = await documentsRoute.GET(
      new Request(`${BASE}/api/companies/${id}/documents`),
      params(id),
    );
    expect(list.status).toBe(200);
    const dl = await downloadRoute.GET(
      new Request(`${BASE}/api/documents/${doc.id}/download`),
      params(doc.id),
    );
    expect(dl.status).toBe(200);
    expect(new Uint8Array(await dl.arrayBuffer())).toEqual(plain);
  });

  it("GET /companies/:id expone el rootHash de los docs aprobados y vigentes", async () => {
    const id = await createCompany();
    const a = (await (await upload(id, uploadForm({}, fakePdf("a")))).json()).data;
    const b = (
      await (await upload(id, uploadForm({ docType: "REG_290" }, fakePdf("b")))).json()
    ).data;
    await docsStore.updateReview(a.id, { review: "APPROVED" });
    await docsStore.updateReview(b.id, { review: "APPROVED" });

    const ra = (await docsStore.findById(a.id))!;
    const rb = (await docsStore.findById(b.id))!;
    const expected = await rootHash([
      { docType: ra.docType, id: ra.id, saltedHash: ra.saltedHash },
      { docType: rb.docType, id: rb.id, saltedHash: rb.saltedHash },
    ]);

    const res = await companyRoute.GET(new Request(`${BASE}/api/companies/${id}`), params(id));
    expect((await res.json()).data.rootHash).toBe(expected);
  });
});
