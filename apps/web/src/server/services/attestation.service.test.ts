import { describe, expect, it } from "vitest";

import { FakeAttesterSigner } from "@/server/chain/attester-signer";
import { FakeChain, isFakeInstruction } from "@/server/chain/fake";
import { AppError } from "@/server/errors";
import type { AttesterSigner } from "@/server/ports/attester-signer";
import { MemoryAuditLog } from "@/server/ports/memory/audit";
import { InMemoryAttestationsStore } from "@/server/ports/memory/attestations";
import { InMemoryCompaniesStore } from "@/server/ports/memory/companies";
import { InMemoryDocumentsStore } from "@/server/ports/memory/documents";
import type { CompanyRecord } from "@/server/ports/companies";
import type { DocType } from "@hacka/shared/domain";
import { rootHash } from "@hacka/shared/hashing";
import { AttestationService, type AttesterActor } from "./attestation.service";

const AUTHORITY = "4fYNw8V4h3d9FQJ9xk2n6jvTz9Y9v5h7L8xFQm9k6h1A";
const NOW = new Date("2026-11-28T12:00:00.000Z");

const attester: AttesterActor = {
  userId: "33333333-3333-4333-8333-333333333333",
  wallet: "AttesterUserWa11et111111111111111111111111",
};

class FailOnceSigner implements AttesterSigner {
  readonly calls: unknown[][] = [];

  constructor(
    private readonly inner: FakeAttesterSigner,
    private readonly failure: Error,
  ) {}

  publicKey(): string {
    return this.inner.publicKey();
  }

  async signAndSend(instructions: unknown[]): Promise<string> {
    this.calls.push(instructions);
    if (this.calls.length === 1) throw this.failure;
    return this.inner.signAndSend(instructions);
  }
}

async function seedDocument(
  documents: InMemoryDocumentsStore,
  companyId: string,
  docType: DocType,
  hashByte: string,
) {
  return documents.create({
    companyId,
    docType,
    blobPath: `docs/${companyId}/${docType}.pdf`,
    iv: "aXYtdGVzdA",
    authTag: "dGFnLXRlc3Q",
    fileSha256: "ab".repeat(32),
    salt: "00".repeat(16),
    saltedHash: hashByte.repeat(32),
    sizeBytes: 128,
    issuedAt: "2026-01-01",
    expiresAt: "2099-12-31",
    consentAt: NOW,
    uploadedBy: "user-1",
  });
}

async function seedReadyCompany(
  companies: InMemoryCompaniesStore,
  documents: InMemoryDocumentsStore,
): Promise<CompanyRecord> {
  const company = await companies.create({
    legalName: "Metalúrgica Andina SRL",
    cuit: "30599999999",
    cuitCommitment: "cd".repeat(32),
    rubro: "metalúrgica",
    isLocalJujuy: false,
    capabilities: {},
    authorityWallet: AUTHORITY,
    status: "PENDING_VERIFICATION",
    consentAt: NOW,
    createdBy: "user-1",
  });
  await seedDocument(documents, company.id, "AFIP_LIBRE_DEUDA", "01");
  await seedDocument(documents, company.id, "ART", "02");
  return company;
}

async function makeHarness() {
  const chain = new FakeChain();
  const attestations = new InMemoryAttestationsStore();
  const companies = new InMemoryCompaniesStore();
  const documents = new InMemoryDocumentsStore();
  const audit = new MemoryAuditLog();
  const serviceFor = (signer: AttesterSigner) =>
    new AttestationService({
      attestations,
      companies,
      documents,
      documentService: {
        currentRootHash: async (companyId) => {
          const active = await documents.listActiveApprovedByCompany(companyId, NOW);
          if (active.length === 0) return null;
          return rootHash(
            active.map((doc) => ({
              docType: doc.docType,
              id: doc.id,
              saltedHash: doc.saltedHash,
            })),
          );
        },
      },
      txBuilder: chain,
      verifier: chain,
      signer,
      audit,
      now: () => NOW,
    });
  return { chain, attestations, companies, documents, audit, serviceFor };
}

function submittedKinds(calls: unknown[][]): Array<string | undefined> {
  return calls.map((instructions) => instructions.find(isFakeInstruction)?.kind);
}

describe("AttestationService.approve", () => {
  it("approve feliz envía ATTEST, verifica y persiste la empresa como VERIFIED", async () => {
    const { chain, attestations, companies, documents, audit, serviceFor } = await makeHarness();
    const company = await seedReadyCompany(companies, documents);
    const signer = new FakeAttesterSigner(chain);

    const result = await serviceFor(signer).approve(company.id, attester);

    expect(result.status).toBe("VERIFIED");
    expect(result.attestationPda).toBe(await chain.attestationPda(AUTHORITY));
    expect((await companies.findById(company.id))?.status).toBe("VERIFIED");
    expect((await attestations.findActiveByCompany(company.id))?.txSignature).toBe(
      result.txSignature,
    );
    expect((await documents.listByCompany(company.id)).every((d) => d.review === "APPROVED"))
      .toBe(true);
    expect((await chain.getAttestation(AUTHORITY))?.rootHash).toBe(result.rootHash);
    expect(audit.events.map((event) => event.action)).toContain("ATTESTATION_APPROVE");
  });

  it("cae a REFRESH_ATTEST cuando ATTEST falla porque la PDA ya existe on-chain", async () => {
    const { chain, attestations, companies, documents, audit, serviceFor } = await makeHarness();
    const company = await seedReadyCompany(companies, documents);
    // Huérfana on-chain: existe la cuenta aunque la BD no tenga attestation
    // activa (la tx anterior confirmó pero el request no llegó a persistirla).
    chain.seedAttestation(AUTHORITY, { authority: AUTHORITY, revoked: false });
    const signer = new FailOnceSigner(
      new FakeAttesterSigner(chain),
      new AppError("CHAIN_MISMATCH", "Allocate: account already in use", 422),
    );

    const result = await serviceFor(signer).approve(company.id, attester);

    expect(signer.calls).toHaveLength(2);
    expect(submittedKinds(signer.calls)).toEqual(["ATTEST", "REFRESH_ATTEST"]);
    expect(result.status).toBe("VERIFIED");
    expect((await attestations.findActiveByCompany(company.id))?.txSignature).toBe(
      result.txSignature,
    );
    expect((await chain.getAttestation(AUTHORITY))?.rootHash).toBe(result.rootHash);
    expect(audit.events.map((event) => event.action)).toEqual(["ATTESTATION_REFRESH"]);
  });

  it("no reintenta ni cambia el kind cuando la BD ya mandaba REFRESH_ATTEST", async () => {
    const { chain, attestations, companies, documents, serviceFor } = await makeHarness();
    const company = await seedReadyCompany(companies, documents);
    const inner = new FakeAttesterSigner(chain);
    const failure = new AppError("CHAIN_MISMATCH", "error de refresh", 422);
    const signer = new FailOnceSigner(inner, failure);
    await attestations.create({
      companyId: company.id,
      attestationPda: await chain.attestationPda(AUTHORITY),
      rootHash: "00".repeat(32),
      isLocal: false,
      issuedAt: NOW,
      expiresAt: new Date("2099-12-31T23:59:59.000Z"),
      issuerWallet: inner.publicKey(),
      txSignature: "old-tx",
    });

    await expect(serviceFor(signer).approve(company.id, attester)).rejects.toBe(failure);

    expect(signer.calls).toHaveLength(1);
    expect(submittedKinds(signer.calls)).toEqual(["REFRESH_ATTEST"]);
    expect((await documents.listByCompany(company.id)).every((d) => d.review === "PENDING"))
      .toBe(true);
  });
});
