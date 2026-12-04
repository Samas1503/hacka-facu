import "server-only";
import { attestationsRepo, type Attestation, type DbOrTx } from "@hacka/db/repos";

import type {
  AttestationRecord,
  AttestationsStore,
  NewAttestationRecord,
} from "@/server/ports/attestations";
import type { AttestationStatus } from "@hacka/shared/domain";

function toRecord(row: Attestation): AttestationRecord {
  return {
    id: row.id,
    companyId: row.companyId,
    attestationPda: row.attestationPda,
    rootHash: row.rootHash,
    isLocal: row.isLocal,
    issuedAt: row.issuedAt,
    expiresAt: row.expiresAt,
    issuerWallet: row.issuerWallet,
    status: row.status,
    txSignature: row.txSignature ?? null,
    revokedReason: row.revokedReason ?? null,
  };
}

/** Adaptador Drizzle sobre `attestationsRepo` de @hacka/db/repos. */
export class DrizzleAttestationsStore implements AttestationsStore {
  constructor(private readonly db: DbOrTx) {}

  private get repo() {
    return attestationsRepo(this.db);
  }

  async create(rec: NewAttestationRecord): Promise<AttestationRecord> {
    const row = await this.repo.create({
      ...(rec.id ? { id: rec.id } : {}),
      companyId: rec.companyId,
      attestationPda: rec.attestationPda,
      rootHash: rec.rootHash,
      isLocal: rec.isLocal,
      issuedAt: rec.issuedAt,
      expiresAt: rec.expiresAt,
      issuerWallet: rec.issuerWallet,
      status: rec.status ?? "ACTIVE",
      txSignature: rec.txSignature,
      revokedReason: rec.revokedReason ?? null,
    });
    return toRecord(row);
  }

  async findActiveByCompany(
    companyId: string,
  ): Promise<AttestationRecord | null> {
    const row = await this.repo.findActiveByCompany(companyId);
    return row ? toRecord(row) : null;
  }

  async listByCompany(companyId: string): Promise<AttestationRecord[]> {
    const rows = await this.repo.listByCompany(companyId);
    return rows
      .map(toRecord)
      .sort((a, b) => a.issuedAt.getTime() - b.issuedAt.getTime());
  }

  async supersedeActiveByCompany(companyId: string): Promise<number> {
    return (await this.repo.supersedeActiveByCompany(companyId)).length;
  }

  async updateStatus(
    id: string,
    status: AttestationStatus,
    reason?: string | null,
  ): Promise<AttestationRecord | null> {
    const row = await this.repo.updateStatus(id, status, reason);
    return row ? toRecord(row) : null;
  }

  async expireStale(now: Date): Promise<number> {
    return (await this.repo.expireStale(now)).length;
  }
}
