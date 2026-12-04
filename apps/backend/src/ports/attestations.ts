import type { AttestationStatus } from "@consorcios/shared/domain";

// Puerto de persistencia de attestations (base-de-datos.md §4: attestations).
// Espejo en BD de `CompanyAttestation` (contratos.md §2). Una sola ACTIVE por empresa.

export interface AttestationRecord {
  id: string;
  companyId: string;
  /** PDA `["attestation", company_authority]` (base58). */
  attestationPda: string;
  /** Hex de 64 (seguridad.md §5). */
  rootHash: string;
  isLocal: boolean;
  issuedAt: Date;
  expiresAt: Date;
  /** Pubkey del attester que firmó la tx. */
  issuerWallet: string;
  status: AttestationStatus;
  txSignature: string | null;
  revokedReason: string | null;
}

export type NewAttestationRecord = Omit<
  AttestationRecord,
  "id" | "status" | "revokedReason"
> & {
  id?: string;
  status?: AttestationStatus;
  revokedReason?: string | null;
};

export interface AttestationsStore {
  create(rec: NewAttestationRecord): Promise<AttestationRecord>;
  findActiveByCompany(companyId: string): Promise<AttestationRecord | null>;
  /** Ordenado por issuedAt ASC. */
  listByCompany(companyId: string): Promise<AttestationRecord[]>;
  /** ACTIVE → SUPERSEDED para la empresa. Devuelve cuántas cambió. */
  supersedeActiveByCompany(companyId: string): Promise<number>;
  updateStatus(
    id: string,
    status: AttestationStatus,
    reason?: string | null,
  ): Promise<AttestationRecord | null>;
  /** ACTIVE con expiresAt < now → EXPIRED. Devuelve cuántas cambió. */
  expireStale(now: Date): Promise<number>;
}
