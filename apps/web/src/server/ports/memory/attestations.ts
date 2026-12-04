import type {
  AttestationRecord,
  AttestationsStore,
  NewAttestationRecord,
} from "@/server/ports/attestations";
import type { AttestationStatus } from "@hacka/shared/domain";

/** Implementación en memoria (tests y dev sin BD). */
export class InMemoryAttestationsStore implements AttestationsStore {
  private readonly rows = new Map<string, AttestationRecord>();

  async create(rec: NewAttestationRecord): Promise<AttestationRecord> {
    const status = rec.status ?? "ACTIVE";
    if (
      status === "ACTIVE" &&
      [...this.rows.values()].some(
        (a) => a.companyId === rec.companyId && a.status === "ACTIVE",
      )
    ) {
      // Igual que el índice único parcial attestations_company_active_idx.
      throw new Error("unique violation: attestations_company_active_idx");
    }
    const record: AttestationRecord = {
      ...rec,
      id: rec.id ?? crypto.randomUUID(),
      status,
      revokedReason: rec.revokedReason ?? null,
    };
    this.rows.set(record.id, record);
    return structuredClone(record);
  }

  async findActiveByCompany(
    companyId: string,
  ): Promise<AttestationRecord | null> {
    const a = [...this.rows.values()].find(
      (x) => x.companyId === companyId && x.status === "ACTIVE",
    );
    return a ? structuredClone(a) : null;
  }

  async listByCompany(companyId: string): Promise<AttestationRecord[]> {
    return [...this.rows.values()]
      .filter((a) => a.companyId === companyId)
      .sort((a, b) => a.issuedAt.getTime() - b.issuedAt.getTime())
      .map((a) => structuredClone(a));
  }

  async supersedeActiveByCompany(companyId: string): Promise<number> {
    let n = 0;
    for (const a of this.rows.values()) {
      if (a.companyId === companyId && a.status === "ACTIVE") {
        a.status = "SUPERSEDED";
        n++;
      }
    }
    return n;
  }

  async updateStatus(
    id: string,
    status: AttestationStatus,
    reason?: string | null,
  ): Promise<AttestationRecord | null> {
    const a = this.rows.get(id);
    if (!a) return null;
    a.status = status;
    a.revokedReason = reason ?? null;
    return structuredClone(a);
  }

  async expireStale(now: Date): Promise<number> {
    let n = 0;
    for (const a of this.rows.values()) {
      if (a.status === "ACTIVE" && a.expiresAt.getTime() < now.getTime()) {
        a.status = "EXPIRED";
        n++;
      }
    }
    return n;
  }
}
