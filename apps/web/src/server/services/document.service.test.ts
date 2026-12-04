import { randomBytes } from "node:crypto";
import { beforeEach, describe, expect, it } from "vitest";

import { AppError } from "@/server/errors";
import { InMemoryCompaniesStore } from "@/server/ports/memory/companies";
import { InMemoryDocumentsStore } from "@/server/ports/memory/documents";
import { MAX_DOCUMENT_BYTES } from "@hacka/shared/api/documents";
import { fromHex, rootHash, saltedHash, sha256 } from "@hacka/shared/hashing";
import { CompanyService, type Actor } from "./company.service";
import { CryptoService } from "./crypto.service";
import { DocumentService, type UploadMeta } from "./document.service";
import {
  FakeStorage,
  VALID_CUIT,
  WALLET,
  containsBytes,
  fakePdf,
} from "../../../test/fixtures/documents";

const KEY = randomBytes(32).toString("base64");
const owner: Actor = { userId: "11111111-1111-4111-8111-111111111111", role: "user" };
const stranger: Actor = { userId: "22222222-2222-4222-8222-222222222222", role: "user" };
const attester: Actor = { userId: "33333333-3333-4333-8333-333333333333", role: "attester" };

const meta: UploadMeta = {
  docType: "ART",
  issuedAt: "2026-01-01",
  expiresAt: "2099-12-31",
  consent: true,
};

let companies: InMemoryCompaniesStore;
let docs: InMemoryDocumentsStore;
let storage: FakeStorage;
let service: DocumentService;
let companyId: string;
const NOW = new Date("2026-06-01T12:00:00Z");

beforeEach(async () => {
  companies = new InMemoryCompaniesStore();
  docs = new InMemoryDocumentsStore();
  storage = new FakeStorage();
  service = new DocumentService(
    docs,
    companies,
    new CryptoService(KEY),
    storage,
    () => NOW,
  );
  const company = await new CompanyService(companies, () => "pepper").create(
    owner.userId,
    {
      legalName: "Metalúrgica Andina SRL",
      cuit: VALID_CUIT,
      rubro: "metalúrgica",
      isLocalJujuy: true,
      authorityWallet: WALLET,
    },
  );
  companyId = company.id;
});

function pdfFile(bytes = fakePdf()) {
  return { bytes, name: "constancia-art-juan-perez.pdf", type: "application/pdf" };
}

async function expectAppError(p: Promise<unknown>, code: string) {
  const err = await p.catch((e: unknown) => e);
  expect(err).toBeInstanceOf(AppError);
  expect((err as AppError).code).toBe(code);
}

describe("DocumentService.upload", () => {
  it("cifra, sube al Blob y guarda hashes; descifrado == original", async () => {
    const plain = fakePdf();
    const uploaded = await service.upload(companyId, pdfFile(plain), meta, owner);

    expect(uploaded.review).toBe("PENDING");
    expect(uploaded.sizeBytes).toBe(plain.length);
    expect(uploaded.fileSha256).toBe(await sha256(plain));
    expect(uploaded).not.toHaveProperty("iv");
    expect(uploaded).not.toHaveProperty("blobPath");

    const record = (await docs.findById(uploaded.id))!;
    expect(record.blobPath).toMatch(
      new RegExp(`^docs/${companyId}/[0-9a-f-]{36}\\.bin$`),
    );
    expect(record.blobPath).not.toContain("juan");
    expect(record.salt).toMatch(/^[0-9a-f]{32}$/);
    expect(record.saltedHash).toBe(
      await saltedHash(fromHex(record.salt), record.fileSha256),
    );
    expect(record.consentAt).toEqual(NOW);
    expect(record.uploadedBy).toBe(owner.userId);

    const stored = storage.blobs.get(record.blobPath)!;
    expect(stored.contentType).toBe("application/octet-stream");
    expect(containsBytes(stored.bytes, plain)).toBe(false);
    expect(containsBytes(stored.bytes, new TextEncoder().encode("%PDF-"))).toBe(false);
    expect(containsBytes(stored.bytes, new TextEncoder().encode("confidencial"))).toBe(false);

    const downloaded = await service.download(uploaded.id, owner);
    expect(downloaded.bytes).toEqual(plain);
    expect(downloaded.contentType).toBe("application/pdf");
    expect(downloaded.fileName).not.toContain("juan");
  });

  it("salt aleatorio: el mismo PDF da saltedHash distinto", async () => {
    const a = await service.upload(companyId, pdfFile(), meta, owner);
    const b = await service.upload(companyId, pdfFile(), meta, owner);
    const ra = (await docs.findById(a.id))!;
    const rb = (await docs.findById(b.id))!;
    expect(ra.fileSha256).toBe(rb.fileSha256);
    expect(ra.saltedHash).not.toBe(rb.saltedHash);
  });

  it("rechaza no-PDF, > 4 MB, vacío y sin consentimiento", async () => {
    await expectAppError(
      service.upload(companyId, pdfFile(new TextEncoder().encode("PK\x03\x04zip")), meta, owner),
      "VALIDATION",
    );
    const big = new Uint8Array(MAX_DOCUMENT_BYTES + 1);
    big.set(new TextEncoder().encode("%PDF-1.7"));
    await expectAppError(service.upload(companyId, pdfFile(big), meta, owner), "VALIDATION");
    await expectAppError(
      service.upload(companyId, pdfFile(new Uint8Array()), meta, owner),
      "VALIDATION",
    );
    await expectAppError(
      service.upload(companyId, pdfFile(), { ...meta, consent: false }, owner),
      "VALIDATION",
    );
    await expectAppError(
      service.upload(companyId, pdfFile(), { ...meta, expiresAt: "2025-01-01" }, owner),
      "VALIDATION",
    );
    expect(storage.blobs.size).toBe(0);
  });

  it("acepta exactamente 4 MB", async () => {
    const exact = new Uint8Array(MAX_DOCUMENT_BYTES);
    exact.set(new TextEncoder().encode("%PDF-1.7"));
    const doc = await service.upload(companyId, pdfFile(exact), meta, owner);
    expect(doc.sizeBytes).toBe(MAX_DOCUMENT_BYTES);
  });

  it("no miembro (ni attester) no puede subir → FORBIDDEN", async () => {
    await expectAppError(service.upload(companyId, pdfFile(), meta, stranger), "FORBIDDEN");
    await expectAppError(service.upload(companyId, pdfFile(), meta, attester), "FORBIDDEN");
    await expectAppError(
      service.upload(crypto.randomUUID(), pdfFile(), meta, owner),
      "NOT_FOUND",
    );
  });

  it("borra el blob si falla la persistencia", async () => {
    docs.create = async () => {
      throw new Error("db caída");
    };
    await expect(service.upload(companyId, pdfFile(), meta, owner)).rejects.toThrow("db caída");
    expect(storage.blobs.size).toBe(0);
  });
});

describe("DocumentService.list / download", () => {
  it("miembros y attester listan metadatos; no miembro → FORBIDDEN", async () => {
    const up = await service.upload(companyId, pdfFile(), meta, owner);
    const items = await service.list(companyId, owner);
    expect(items.map((d) => d.id)).toEqual([up.id]);
    for (const key of ["iv", "authTag", "blobPath", "salt", "saltedHash"]) {
      expect(items[0]).not.toHaveProperty(key);
    }
    expect((await service.list(companyId, attester)).length).toBe(1);
    await expectAppError(service.list(companyId, stranger), "FORBIDDEN");
  });

  it("download: attester sí, no miembro no, inexistente → NOT_FOUND", async () => {
    const plain = fakePdf("otro");
    const up = await service.upload(companyId, pdfFile(plain), meta, owner);
    expect((await service.download(up.id, attester)).bytes).toEqual(plain);
    await expectAppError(service.download(up.id, stranger), "FORBIDDEN");
    await expectAppError(service.download(crypto.randomUUID(), owner), "NOT_FOUND");
  });

  it("download falla si el ciphertext fue alterado", async () => {
    const up = await service.upload(companyId, pdfFile(), meta, owner);
    const record = (await docs.findById(up.id))!;
    storage.blobs.get(record.blobPath)!.bytes[0] ^= 0xff;
    await expectAppError(service.download(up.id, owner), "INTERNAL");
  });

  it("documento borrado no se lista ni se descarga", async () => {
    const up = await service.upload(companyId, pdfFile(), meta, owner);
    await docs.softDelete(up.id);
    expect(await service.list(companyId, owner)).toEqual([]);
    await expectAppError(service.download(up.id, owner), "NOT_FOUND");
  });
});

describe("DocumentService.currentRootHash", () => {
  it("null sin documentos aprobados vigentes", async () => {
    await service.upload(companyId, pdfFile(), meta, owner);
    expect(await service.currentRootHash(companyId)).toBeNull();
  });

  it("coincide con rootHash calculado a mano sobre aprobados y vigentes", async () => {
    const art = await service.upload(companyId, pdfFile(fakePdf("art")), meta, owner);
    const afip = await service.upload(
      companyId,
      pdfFile(fakePdf("afip")),
      { ...meta, docType: "AFIP_LIBRE_DEUDA" },
      owner,
    );
    const expired = await service.upload(
      companyId,
      pdfFile(fakePdf("iso")),
      { ...meta, docType: "ISO", issuedAt: "2025-01-01", expiresAt: "2026-05-31" },
      owner,
    );
    const pending = await service.upload(
      companyId,
      pdfFile(fakePdf("seguro")),
      { ...meta, docType: "SEGURO" },
      owner,
    );
    const rejected = await service.upload(
      companyId,
      pdfFile(fakePdf("flota")),
      { ...meta, docType: "FLOTA" },
      owner,
    );
    await docs.updateReview(art.id, { review: "APPROVED" });
    await docs.updateReview(afip.id, { review: "APPROVED" });
    await docs.updateReview(expired.id, { review: "APPROVED" });
    await docs.updateReview(rejected.id, { review: "REJECTED" });
    void pending;

    const ra = (await docs.findById(art.id))!;
    const rf = (await docs.findById(afip.id))!;
    // Orden docType ASC: AFIP_LIBRE_DEUDA < ART.
    const manual = await sha256(
      new Uint8Array([...fromHex(rf.saltedHash), ...fromHex(ra.saltedHash)]),
    );

    const got = await service.currentRootHash(companyId);
    expect(got).toBe(manual);
    expect(got).toBe(
      await rootHash([
        { docType: ra.docType, id: ra.id, saltedHash: ra.saltedHash },
        { docType: rf.docType, id: rf.id, saltedHash: rf.saltedHash },
      ]),
    );
  });
});
