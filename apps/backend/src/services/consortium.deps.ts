import type { AttestationStatus } from "@consorcios/shared/domain";
import type { TenderRequirements } from "@consorcios/shared/domain";

/**
 * Lector mínimo de attestations (#16). Al mergear se unifica con AttestationsStore.
 * Firma exacta acordada con el agente de attestations.
 */
export interface ActiveAttestation {
  id: string;
  companyId: string;
  attestationPda: string;
  rootHash: string;
  isLocal: boolean;
  issuedAt: Date;
  expiresAt: Date;
  issuerWallet: string;
  status: AttestationStatus;
  txSignature: string | null;
  revokedReason: string | null;
}

export interface AttestationsReader {
  findActiveByCompany(
    companyId: string,
  ): Promise<ActiveAttestation | null>;
}

/** Lector mínimo de pliegos (#19) para compatibility; overrideable en tests. */
export interface TenderSummary {
  id: string;
  title: string;
  requiredLocalBps: number;
  requirements: TenderRequirements | Record<string, unknown>;
}

export interface TendersReader {
  findById(id: string): Promise<TenderSummary | null>;
}

/** Memoria vacía: sin attestations (tests seed-ean vía override). */
export class EmptyAttestationsReader implements AttestationsReader {
  async findActiveByCompany(
    _companyId: string,
  ): Promise<ActiveAttestation | null> {
    void _companyId;
    return null;
  }
}

/** Memoria seedable de attestations para tests. */
export class MemoryAttestationsReader implements AttestationsReader {
  private readonly byCompany = new Map<string, ActiveAttestation>();

  seed(att: ActiveAttestation): void {
    this.byCompany.set(att.companyId, structuredClone(att));
  }

  async findActiveByCompany(
    companyId: string,
  ): Promise<ActiveAttestation | null> {
    const a = this.byCompany.get(companyId);
    return a && a.status === "ACTIVE" ? structuredClone(a) : null;
  }
}

/** Memoria seedable de pliegos para tests. */
export class MemoryTendersReader implements TendersReader {
  private readonly byId = new Map<string, TenderSummary>();

  seed(tender: TenderSummary): void {
    this.byId.set(tender.id, structuredClone(tender));
  }

  async findById(id: string): Promise<TenderSummary | null> {
    const t = this.byId.get(id);
    return t ? structuredClone(t) : null;
  }
}

export class EmptyTendersReader implements TendersReader {
  async findById(_id: string): Promise<TenderSummary | null> {
    void _id;
    return null;
  }
}
