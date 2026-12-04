import type {
  ConsortiaStore,
  ConsortiumMemberPatch,
  ConsortiumMemberRecord,
  ConsortiumPatch,
  ConsortiumRecord,
  NewConsortium,
  NewConsortiumMember,
  NewTxLog,
  TxLogRecord,
} from "@/server/ports/consortia";
import type { ConsortiumStatus } from "@hacka/shared/domain";

/** Implementación en memoria (tests y dev sin BD). */
export class InMemoryConsortiaStore implements ConsortiaStore {
  private readonly consortia = new Map<string, ConsortiumRecord>();
  private readonly members = new Map<string, ConsortiumMemberRecord[]>();
  private readonly txLog = new Map<string, TxLogRecord>();
  private readonly onchainIds = new Map<string, bigint>();

  async create(
    data: NewConsortium,
    members: NewConsortiumMember[],
  ): Promise<{ consortium: ConsortiumRecord; members: ConsortiumMemberRecord[] }> {
    const now = new Date();
    const id = data.id ?? crypto.randomUUID();
    const record: ConsortiumRecord = {
      name: data.name,
      tenderId: data.tenderId,
      onchainId: data.onchainId,
      creatorWallet: data.creatorWallet,
      consortiumPda: data.consortiumPda,
      fundVault: data.fundVault,
      representativeCompanyId: data.representativeCompanyId,
      status: data.status,
      deadlineAt: data.deadlineAt,
      fundTotal: data.fundTotal,
      localShareBps: data.localShareBps,
      bidGuaranteePolicy: data.bidGuaranteePolicy,
      reserveBps: data.reserveBps,
      reserveVault: data.reserveVault,
      expensePayees: structuredClone(data.expensePayees),
      contractDraftId: data.contractDraftId,
      contractHash: data.contractHash,
      tenderRefHash: data.tenderRefHash,
      createTx: data.createTx,
      outcomeTx: data.outcomeTx,
      lastReconciledAt: data.lastReconciledAt,
      id,
      createdAt: now,
      updatedAt: now,
    };
    this.consortia.set(id, record);
    const memberRows = members.map((m) => toMember(id, m, now));
    this.members.set(id, memberRows);
    return {
      consortium: cloneConsortium(record),
      members: memberRows.map(cloneMember),
    };
  }

  async findById(id: string): Promise<ConsortiumRecord | null> {
    const c = this.consortia.get(id);
    return c ? cloneConsortium(c) : null;
  }

  async findByPda(pda: string): Promise<ConsortiumRecord | null> {
    const c = [...this.consortia.values()].find((x) => x.consortiumPda === pda);
    return c ? cloneConsortium(c) : null;
  }

  async update(
    id: string,
    patch: ConsortiumPatch,
  ): Promise<ConsortiumRecord | null> {
    const c = this.consortia.get(id);
    if (!c) return null;
    const defined = Object.fromEntries(
      Object.entries(patch).filter(([, v]) => v !== undefined),
    ) as ConsortiumPatch;
    const next: ConsortiumRecord = {
      ...c,
      ...defined,
      expensePayees: defined.expensePayees
        ? structuredClone(defined.expensePayees)
        : c.expensePayees,
      updatedAt: new Date(),
    };
    this.consortia.set(id, next);
    return cloneConsortium(next);
  }

  async setStatus(
    id: string,
    status: ConsortiumStatus,
  ): Promise<ConsortiumRecord | null> {
    return this.update(id, { status });
  }

  async replaceMembers(
    consortiumId: string,
    members: NewConsortiumMember[],
  ): Promise<ConsortiumMemberRecord[]> {
    const now = new Date();
    const rows = members.map((m) => toMember(consortiumId, m, now));
    this.members.set(consortiumId, rows);
    return rows.map(cloneMember);
  }

  async listMembers(consortiumId: string): Promise<ConsortiumMemberRecord[]> {
    return (this.members.get(consortiumId) ?? []).map(cloneMember);
  }

  async updateMember(
    consortiumId: string,
    companyId: string,
    patch: ConsortiumMemberPatch,
  ): Promise<ConsortiumMemberRecord | null> {
    const rows = this.members.get(consortiumId);
    if (!rows) return null;
    const idx = rows.findIndex((m) => m.companyId === companyId);
    if (idx === -1) return null;
    const defined = Object.fromEntries(
      Object.entries(patch).filter(([, v]) => v !== undefined),
    ) as ConsortiumMemberPatch;
    const next: ConsortiumMemberRecord = {
      ...rows[idx],
      ...defined,
      updatedAt: new Date(),
    };
    rows[idx] = next;
    return cloneMember(next);
  }

  async listAll(): Promise<ConsortiumRecord[]> {
    return [...this.consortia.values()].map(cloneConsortium);
  }

  async listByCompanyIds(companyIds: string[]): Promise<ConsortiumRecord[]> {
    if (companyIds.length === 0) return [];
    const set = new Set(companyIds);
    const out: ConsortiumRecord[] = [];
    for (const [id, members] of this.members) {
      if (members.some((m) => set.has(m.companyId))) {
        const c = this.consortia.get(id);
        if (c) out.push(cloneConsortium(c));
      }
    }
    return out.sort(
      (a, b) =>
        a.createdAt.getTime() - b.createdAt.getTime() ||
        (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
    );
  }

  async nextOnchainId(creatorWallet: string): Promise<bigint> {
    const current = this.onchainIds.get(creatorWallet) ?? BigInt(0);
    const next = current + BigInt(1);
    this.onchainIds.set(creatorWallet, next);
    // Si ya hay consorcios persistidos con ese creator, respetar el máximo.
    let max = next;
    for (const c of this.consortia.values()) {
      if (c.creatorWallet === creatorWallet && c.onchainId != null) {
        const candidate = c.onchainId + BigInt(1);
        if (candidate > max) max = candidate;
      }
    }
    this.onchainIds.set(creatorWallet, max);
    return max;
  }

  async findTxBySignature(signature: string): Promise<TxLogRecord | null> {
    const row = this.txLog.get(signature);
    return row ? cloneTx(row) : null;
  }

  async insertTx(entry: NewTxLog): Promise<TxLogRecord> {
    if (this.txLog.has(entry.signature)) {
      throw new Error("unique violation: tx_log.signature");
    }
    const row: TxLogRecord = {
      ...entry,
      verifiedAt: entry.verifiedAt ?? new Date(),
    };
    this.txLog.set(row.signature, row);
    return cloneTx(row);
  }

  async upsertTx(entry: NewTxLog): Promise<TxLogRecord> {
    const row: TxLogRecord = {
      ...entry,
      verifiedAt: entry.verifiedAt ?? new Date(),
    };
    this.txLog.set(row.signature, row);
    return cloneTx(row);
  }

  async listTxByEntity(entityId: string): Promise<TxLogRecord[]> {
    return [...this.txLog.values()]
      .filter((t) => t.entityId === entityId)
      .map(cloneTx);
  }
}

function toMember(
  consortiumId: string,
  m: NewConsortiumMember,
  now: Date,
): ConsortiumMemberRecord {
  return {
    consortiumId,
    companyId: m.companyId,
    memberWallet: m.memberWallet,
    shareBps: m.shareBps,
    fundAmount: m.fundAmount,
    position: m.position,
    signedAt: m.signedAt ?? null,
    signTx: m.signTx ?? null,
    deposited: m.deposited ?? BigInt(0),
    refundedAt: m.refundedAt ?? null,
    refundTx: m.refundTx ?? null,
    createdAt: now,
    updatedAt: now,
  };
}

function cloneConsortium(c: ConsortiumRecord): ConsortiumRecord {
  return structuredClone(c);
}

function cloneMember(m: ConsortiumMemberRecord): ConsortiumMemberRecord {
  return structuredClone(m);
}

function cloneTx(t: TxLogRecord): TxLogRecord {
  return structuredClone(t);
}
