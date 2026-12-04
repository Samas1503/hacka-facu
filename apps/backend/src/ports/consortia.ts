import type { ConsortiumStatus, TxKind } from "@consorcios/shared/domain";

export type ExpensePayee = { wallet: string; label: string };

export interface ConsortiumRecord {
  id: string;
  name: string;
  tenderId: string | null;
  onchainId: bigint | null;
  creatorWallet: string | null;
  consortiumPda: string | null;
  fundVault: string | null;
  representativeCompanyId: string | null;
  status: ConsortiumStatus;
  deadlineAt: Date | null;
  fundTotal: bigint;
  localShareBps: number;
  bidGuaranteePolicy: string | null;
  reserveBps: number;
  reserveVault: string | null;
  expensePayees: ExpensePayee[];
  contractDraftId: string | null;
  contractHash: string | null;
  tenderRefHash: string | null;
  createTx: string | null;
  outcomeTx: string | null;
  lastReconciledAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export type NewConsortium = Omit<
  ConsortiumRecord,
  "id" | "createdAt" | "updatedAt"
> & { id?: string };

export type ConsortiumPatch = Partial<
  Omit<ConsortiumRecord, "id" | "createdAt" | "updatedAt">
>;

export interface ConsortiumMemberRecord {
  consortiumId: string;
  companyId: string;
  memberWallet: string;
  shareBps: number;
  fundAmount: bigint;
  position: number;
  signedAt: Date | null;
  signTx: string | null;
  deposited: bigint;
  refundedAt: Date | null;
  refundTx: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export type NewConsortiumMember = Omit<
  ConsortiumMemberRecord,
  "consortiumId" | "createdAt" | "updatedAt" | "signedAt" | "signTx" | "deposited" | "refundedAt" | "refundTx"
> & {
  signedAt?: Date | null;
  signTx?: string | null;
  deposited?: bigint;
  refundedAt?: Date | null;
  refundTx?: string | null;
};

export type ConsortiumMemberPatch = Partial<
  Omit<ConsortiumMemberRecord, "consortiumId" | "companyId" | "createdAt" | "updatedAt">
>;

export type TxLogStatus = "CONFIRMED" | "FAILED" | "MISMATCH";

export interface TxLogRecord {
  signature: string;
  kind: TxKind;
  entityType: string;
  entityId: string;
  actorUserId: string | null;
  slot: bigint | null;
  status: TxLogStatus;
  event: unknown;
  verifiedAt: Date;
}

export type NewTxLog = Omit<TxLogRecord, "verifiedAt"> & {
  verifiedAt?: Date;
};

/** Persistencia de consorcios, miembros y tx_log (base-de-datos.md §4). */
export interface ConsortiaStore {
  create(
    data: NewConsortium,
    members: NewConsortiumMember[],
  ): Promise<{ consortium: ConsortiumRecord; members: ConsortiumMemberRecord[] }>;
  findById(id: string): Promise<ConsortiumRecord | null>;
  findByPda(pda: string): Promise<ConsortiumRecord | null>;
  update(id: string, patch: ConsortiumPatch): Promise<ConsortiumRecord | null>;
  setStatus(id: string, status: ConsortiumStatus): Promise<ConsortiumRecord | null>;
  replaceMembers(
    consortiumId: string,
    members: NewConsortiumMember[],
  ): Promise<ConsortiumMemberRecord[]>;
  listMembers(consortiumId: string): Promise<ConsortiumMemberRecord[]>;
  updateMember(
    consortiumId: string,
    companyId: string,
    patch: ConsortiumMemberPatch,
  ): Promise<ConsortiumMemberRecord | null>;
  /** Consorcios donde alguna de las empresas figura como socio. */
  listByCompanyIds(companyIds: string[]): Promise<ConsortiumRecord[]>;
  /** Opcional para reconciliación global/backfill administrativo. */
  listAll?(): Promise<ConsortiumRecord[]>;
  /** Próximo onchainId (u64) único por creatorWallet. */
  nextOnchainId(creatorWallet: string): Promise<bigint>;

  findTxBySignature(signature: string): Promise<TxLogRecord | null>;
  insertTx(entry: NewTxLog): Promise<TxLogRecord>;
  upsertTx(entry: NewTxLog): Promise<TxLogRecord>;
  listTxByEntity(entityId: string): Promise<TxLogRecord[]>;
}
