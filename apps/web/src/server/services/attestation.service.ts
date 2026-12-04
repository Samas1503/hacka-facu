import "server-only";

import type { ChainVerifier, TxBuilder, TxKind } from "@/server/chain/ports";
import { AppError } from "@/server/errors";
import type { AttesterSigner } from "@/server/ports/attester-signer";
import type {
  AttestationRecord,
  AttestationsStore,
} from "@/server/ports/attestations";
import type { AuditLog } from "@/server/ports/audit";
import type { CompaniesStore, CompanyRecord } from "@/server/ports/companies";
import type { DocumentRecord, DocumentsStore } from "@/server/ports/documents";
import { toMeta, type DocumentService } from "@/server/services/document.service";
import type {
  ApproveCompanyResponse,
  AttesterQueueResponse,
  RejectCompanyResponse,
  RevokeCompanyResponse,
} from "@hacka/shared/api/attester";
import type { CompanyPublicProfile } from "@hacka/shared/api/companies";
import { maskCuit } from "@hacka/shared/cuit";
import type { DocType } from "@hacka/shared/domain";
import { fromHex, rootHash } from "@hacka/shared/hashing";

/** Attester autenticado (Session con role `attester`). */
export interface AttesterActor {
  userId: string;
  wallet: string;
}

export type AttestationSummary = NonNullable<CompanyPublicProfile["attestation"]>;

export interface AttestationServiceDeps {
  attestations: AttestationsStore;
  companies: CompaniesStore;
  documents: DocumentsStore;
  documentService: Pick<DocumentService, "currentRootHash">;
  txBuilder: TxBuilder;
  verifier: ChainVerifier;
  signer: AttesterSigner;
  audit: AuditLog;
  now?: () => Date;
}

const BASE_REQUIRED: DocType[] = ["AFIP_LIBRE_DEUDA", "ART"];

/** Docs obligatorios para la attestation (clases.md §2 AttestationService). */
export function requiredDocTypes(isLocalJujuy: boolean): DocType[] {
  return isLocalJujuy ? [...BASE_REQUIRED, "REG_290"] : [...BASE_REQUIRED];
}

function today(now: Date): string {
  return now.toISOString().slice(0, 10);
}

/** Fin del día UTC de una fecha `YYYY-MM-DD` (el doc es vigente todo ese día). */
function endOfDay(date: string): Date {
  return new Date(`${date}T23:59:59.000Z`);
}

/**
 * Cola del attester y ciclo de vida de `CompanyAttestation`
 * (arquitectura.md §3.2 · clases.md §2 · contratos.md §2).
 * Orden en approve/revoke: tx → verify → recién ahí se persiste (si la cadena
 * falla no queda nada guardado).
 */
export class AttestationService {
  private readonly now: () => Date;

  constructor(private readonly deps: AttestationServiceDeps) {
    this.now = deps.now ?? (() => new Date());
  }

  /** Empresas `PENDING_VERIFICATION` con sus documentos y estado de revisión. */
  async queue(): Promise<AttesterQueueResponse> {
    const companies = (await this.deps.companies.list({})).items.filter(
      (c) => c.status === "PENDING_VERIFICATION",
    );
    const items = await Promise.all(
      companies.map(async (c) => {
        const docs = await this.deps.documents.listByCompany(c.id);
        return {
          companyId: c.id,
          legalName: c.legalName,
          cuitMasked: maskCuit(c.cuit),
          rubro: c.rubro,
          isLocalJujuy: c.isLocalJujuy,
          status: c.status,
          documentsPending: docs.filter((d) => d.review === "PENDING").length,
          missingRequired: this.evaluateRequired(c, docs).missing,
          documents: docs.map(toMeta),
          submittedAt: c.createdAt.toISOString(),
        };
      }),
    );
    return { items };
  }

  async approve(
    companyId: string,
    attester: AttesterActor,
  ): Promise<ApproveCompanyResponse> {
    const company = await this.requireCompany(companyId);
    if (company.status === "UNCLAIMED") {
      throw new AppError("CONFLICT", "La empresa no fue reclamada");
    }
    const authority = company.authorityWallet;
    if (!authority) {
      throw new AppError("VALIDATION", "La empresa no tiene wallet authority");
    }

    const now = this.now();
    const docs = await this.deps.documents.listByCompany(companyId);
    const { missing, expired, chosen } = this.evaluateRequired(company, docs);
    if (missing.length > 0) {
      throw new AppError(
        "VALIDATION",
        `Faltan documentos obligatorios vigentes: ${missing.join(", ")}`,
        400,
        { missing, expired },
      );
    }

    // El attester aprueba en este paso los docs vigentes pendientes de revisión.
    const vigentes = docs.filter(
      (d) => d.review !== "REJECTED" && d.expiresAt >= today(now),
    );
    const toApprove = vigentes.filter((d) => d.review === "PENDING");
    const expectedRoot = await rootHash(
      vigentes.map((d) => ({
        docType: d.docType,
        id: d.id,
        saltedHash: d.saltedHash,
      })),
    );

    const expiresDate = chosen
      .map((d) => d.expiresAt)
      .reduce((min, d) => (d < min ? d : min));
    const expiresAt = endOfDay(expiresDate);

    const pda = await this.deps.txBuilder.attestationPda(authority);
    const active = await this.deps.attestations.findActiveByCompany(companyId);
    const kind: TxKind =
      active && active.attestationPda === pda ? "REFRESH_ATTEST" : "ATTEST";
    const params = {
      authority,
      rootHash: fromHex(expectedRoot),
      cuitCommitment: fromHex(company.cuitCommitment),
      isLocal: company.isLocalJujuy,
      expiresAt: BigInt(Math.floor(expiresAt.getTime() / 1000)),
    };
    const instructions =
      kind === "REFRESH_ATTEST"
        ? await this.deps.txBuilder.refreshAttestation(params)
        : await this.deps.txBuilder.attest(params);

    const issuer = this.deps.signer.publicKey();
    // La PDA puede existir on-chain aunque no haya una attestation ACTIVE en BD
    // (caso típico: una tx previa confirmó pero el request falló antes de
    // persistir). En ese escenario `attest` usa `init` y falla con
    // "already in use"; la recuperación correcta es reintentar una sola vez con
    // `refresh_attestation`. El RPC no normaliza ese error de preflight y un
    // timeout post-send puede representar la misma situación, por lo que el
    // fallback aplica a cualquier fallo del ATTEST inicial: si la causa era
    // otra, el refresh fallará con el error real.
    let signature: string;
    let effectiveKind: TxKind = kind;
    try {
      signature = await this.deps.signer.signAndSend(instructions);
    } catch (error) {
      if (kind !== "ATTEST") throw error;
      const refreshInstructions = await this.deps.txBuilder.refreshAttestation(params);
      signature = await this.deps.signer.signAndSend(refreshInstructions);
      effectiveKind = "REFRESH_ATTEST";
    }
    await this.deps.verifier.verify(signature, {
      kind: effectiveKind,
      entity: { attestationPda: pda, signer: issuer },
    });

    // --- Confirmado on-chain: persistir ---
    for (const d of toApprove) {
      await this.deps.documents.updateReview(d.id, {
        review: "APPROVED",
        reviewedBy: attester.userId,
        reviewedAt: now,
      });
    }
    const stored = await this.deps.documentService.currentRootHash(companyId);
    if (stored !== expectedRoot) {
      // No debería pasar: el conjunto de docs cambió entre el cálculo y la firma.
      throw new AppError("INTERNAL", "rootHash inconsistente tras aprobar", 500, {
        expected: expectedRoot,
        stored,
      });
    }

    const superseded =
      await this.deps.attestations.supersedeActiveByCompany(companyId);
    const record = await this.deps.attestations.create({
      companyId,
      attestationPda: pda,
      rootHash: expectedRoot,
      isLocal: company.isLocalJujuy,
      issuedAt: now,
      expiresAt,
      issuerWallet: issuer,
      txSignature: signature,
    });
    await this.deps.companies.setStatus(companyId, "VERIFIED");
    await this.deps.audit.log({
      action:
        effectiveKind === "REFRESH_ATTEST" ? "ATTESTATION_REFRESH" : "ATTESTATION_APPROVE",
      actorId: attester.userId,
      actorWallet: attester.wallet,
      entityType: "company",
      entityId: companyId,
      metadata: {
        attestationId: record.id,
        attestationPda: pda,
        rootHash: expectedRoot,
        txSignature: signature,
        approvedDocuments: toApprove.map((d) => d.id),
        superseded,
      },
    });

    return {
      companyId,
      status: "VERIFIED",
      attestationPda: pda,
      rootHash: expectedRoot,
      expiresAt: expiresAt.toISOString(),
      txSignature: signature,
    };
  }

  async reject(
    companyId: string,
    reason: string,
    attester?: AttesterActor,
  ): Promise<RejectCompanyResponse> {
    const company = await this.requireCompany(companyId);
    if (company.status !== "PENDING_VERIFICATION") {
      throw new AppError(
        "CONFLICT",
        `Solo se rechazan empresas pendientes (estado: ${company.status})`,
      );
    }
    await this.deps.companies.setStatus(companyId, "REJECTED");
    await this.deps.audit.log({
      action: "ATTESTATION_REJECT",
      actorId: attester?.userId,
      actorWallet: attester?.wallet,
      entityType: "company",
      entityId: companyId,
      metadata: { reason },
    });
    return { companyId, status: "REJECTED", reason };
  }

  async revoke(
    companyId: string,
    reason: string,
    attester?: AttesterActor,
  ): Promise<RevokeCompanyResponse> {
    const company = await this.requireCompany(companyId);
    const active = await this.deps.attestations.findActiveByCompany(companyId);
    if (!active) {
      throw new AppError("CONFLICT", "La empresa no tiene attestation activa");
    }
    const instructions = await this.deps.txBuilder.revokeAttestation({
      authority: company.authorityWallet ?? "",
      attestation: active.attestationPda,
    });
    const issuer = this.deps.signer.publicKey();
    const signature = await this.deps.signer.signAndSend(instructions);
    await this.deps.verifier.verify(signature, {
      kind: "REVOKE_ATTEST",
      entity: { attestationPda: active.attestationPda, signer: issuer },
    });

    await this.deps.attestations.updateStatus(active.id, "REVOKED", reason);
    await this.deps.companies.setStatus(companyId, "REVOKED");
    await this.deps.audit.log({
      action: "ATTESTATION_REVOKE",
      actorId: attester?.userId,
      actorWallet: attester?.wallet,
      entityType: "company",
      entityId: companyId,
      metadata: {
        attestationId: active.id,
        attestationPda: active.attestationPda,
        txSignature: signature,
        reason,
      },
    });
    return { companyId, status: "REVOKED", txSignature: signature };
  }

  /** Cron: ACTIVE vencidas → EXPIRED en BD. Devuelve cuántas cambió. */
  async expireStale(): Promise<number> {
    return this.deps.attestations.expireStale(this.now());
  }

  /** Resumen para el perfil: la ACTIVE, o la más reciente si no hay ninguna activa. */
  async summary(companyId: string): Promise<AttestationSummary | null> {
    const a =
      (await this.deps.attestations.findActiveByCompany(companyId)) ??
      latest(await this.deps.attestations.listByCompany(companyId));
    if (!a) return null;
    return {
      status: a.status,
      expiresAt: a.expiresAt.toISOString(),
      isLocal: a.isLocal,
      attestationPda: a.attestationPda,
    };
  }

  /**
   * Por cada tipo obligatorio elige el doc vigente (no rechazado) que vence más
   * tarde. `expired` = tipos que solo tienen docs vencidos.
   */
  private evaluateRequired(
    company: CompanyRecord,
    docs: DocumentRecord[],
  ): { missing: DocType[]; expired: DocType[]; chosen: DocumentRecord[] } {
    const day = today(this.now());
    const missing: DocType[] = [];
    const expired: DocType[] = [];
    const chosen: DocumentRecord[] = [];
    for (const type of requiredDocTypes(company.isLocalJujuy)) {
      const ofType = docs.filter(
        (d) => d.docType === type && d.review !== "REJECTED",
      );
      const valid = ofType
        .filter((d) => d.expiresAt >= day)
        .sort((a, b) => (a.expiresAt < b.expiresAt ? 1 : -1));
      if (valid.length > 0) {
        chosen.push(valid[0]);
      } else {
        missing.push(type);
        if (ofType.length > 0) expired.push(type);
      }
    }
    return { missing, expired, chosen };
  }

  private async requireCompany(id: string): Promise<CompanyRecord> {
    const company = await this.deps.companies.findById(id);
    if (!company) {
      throw new AppError("NOT_FOUND", "Empresa no encontrada");
    }
    return company;
  }
}

function latest(list: AttestationRecord[]): AttestationRecord | null {
  return list.length > 0 ? list[list.length - 1] : null;
}
