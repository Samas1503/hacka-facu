import "server-only";

import { consortiaRepo, txLogRepo } from "@hacka/db/repos";
import type {
  ConsortiaStore,
  ConsortiumMemberPatch,
  ConsortiumMemberRecord,
  ConsortiumPatch,
  ConsortiumRecord,
  ExpensePayee,
  NewConsortium,
  NewConsortiumMember,
  NewTxLog,
  TxLogRecord,
  TxLogStatus,
} from "@/server/ports/consortia";
import type { ConsortiumStatus, TxKind } from "@hacka/shared/domain";
import { getAppDb } from "./db";

type DbConsortium = Awaited<ReturnType<ReturnType<typeof consortiaRepo>["findById"]>>;
type DbMember = Awaited<ReturnType<ReturnType<typeof consortiaRepo>["listMembers"]>>[number];
type DbTx = Awaited<ReturnType<ReturnType<typeof txLogRepo>["findBySignature"]>>;

function mapConsortium(row: NonNullable<DbConsortium>): ConsortiumRecord {
  return {
    id: row.id,
    name: row.name,
    tenderId: row.tenderId,
    onchainId: row.onchainId,
    creatorWallet: row.creatorWallet,
    consortiumPda: row.consortiumPda,
    fundVault: row.fundVault,
    representativeCompanyId: row.representativeCompanyId,
    status: row.status,
    deadlineAt: row.deadlineAt,
    fundTotal: row.fundTotal,
    localShareBps: row.localShareBps,
    bidGuaranteePolicy: row.bidGuaranteePolicy,
    reserveBps: row.reserveBps,
    reserveVault: row.reserveVault,
    expensePayees: (row.expensePayees ?? []) as ExpensePayee[],
    contractDraftId: row.contractDraftId,
    contractHash: row.contractHash,
    tenderRefHash: row.tenderRefHash,
    createTx: row.createTx,
    outcomeTx: row.outcomeTx,
    lastReconciledAt: row.lastReconciledAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function mapMember(row: DbMember): ConsortiumMemberRecord {
  return {
    consortiumId: row.consortiumId,
    companyId: row.companyId,
    memberWallet: row.memberWallet,
    shareBps: row.shareBps,
    fundAmount: row.fundAmount,
    position: row.position,
    signedAt: row.signedAt,
    signTx: row.signTx,
    deposited: row.deposited,
    refundedAt: row.refundedAt,
    refundTx: row.refundTx,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function mapTx(row: NonNullable<DbTx>): TxLogRecord {
  return {
    signature: row.signature,
    kind: row.kind as TxKind,
    entityType: row.entityType,
    entityId: row.entityId,
    actorUserId: row.actorUserId,
    slot: row.slot,
    status: row.status as TxLogStatus,
    event: row.event,
    verifiedAt: row.verifiedAt,
  };
}

/** Adaptador Drizzle sobre consortiaRepo + txLogRepo. */
export function drizzleConsortiaStore(): ConsortiaStore {
  const db = getAppDb();
  const consortia = consortiaRepo(db);
  const txs = txLogRepo(db);

  return {
    async create(data: NewConsortium, members: NewConsortiumMember[]) {
      const row = await consortia.create({
        id: data.id,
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
        expensePayees: data.expensePayees,
        contractDraftId: data.contractDraftId,
        contractHash: data.contractHash,
        tenderRefHash: data.tenderRefHash,
        createTx: data.createTx,
        outcomeTx: data.outcomeTx,
        lastReconciledAt: data.lastReconciledAt,
      });
      const memberRows = await consortia.replaceMembers(
        row.id,
        members.map((m) => ({
          consortiumId: row.id,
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
        })),
      );
      return {
        consortium: mapConsortium(row),
        members: memberRows.map(mapMember),
      };
    },

    async findById(id) {
      const row = await consortia.findById(id);
      return row ? mapConsortium(row) : null;
    },

    async findByPda(pda) {
      const row = await consortia.findByPda(pda);
      return row ? mapConsortium(row) : null;
    },

    async update(id, patch: ConsortiumPatch) {
      const row = await consortia.update(id, patch);
      return row ? mapConsortium(row) : null;
    },

    async setStatus(id, status: ConsortiumStatus) {
      const row = await consortia.setStatus(id, status);
      return row ? mapConsortium(row) : null;
    },

    async replaceMembers(consortiumId, members) {
      const rows = await consortia.replaceMembers(
        consortiumId,
        members.map((m) => ({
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
        })),
      );
      return rows.map(mapMember);
    },

    async listMembers(consortiumId) {
      return (await consortia.listMembers(consortiumId)).map(mapMember);
    },

    async updateMember(consortiumId, companyId, patch: ConsortiumMemberPatch) {
      const row = await consortia.updateMember(consortiumId, companyId, patch);
      return row ? mapMember(row) : null;
    },

    async listAll() {
      return (await consortia.list()).map(mapConsortium);
    },

    async listByCompanyIds(companyIds) {
      if (companyIds.length === 0) return [];
      const seen = new Set<string>();
      const out: ConsortiumRecord[] = [];
      for (const companyId of companyIds) {
        const rows = await consortia.listByCompany(companyId);
        for (const { consortium } of rows) {
          if (seen.has(consortium.id)) continue;
          seen.add(consortium.id);
          out.push(mapConsortium(consortium));
        }
      }
      return out.sort(
        (a, b) =>
          a.createdAt.getTime() - b.createdAt.getTime() ||
          (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
      );
    },

    async nextOnchainId(creatorWallet) {
      const all = await consortia.list();
      let max = BigInt(0);
      for (const c of all) {
        if (c.creatorWallet === creatorWallet && c.onchainId != null) {
          if (c.onchainId > max) max = c.onchainId;
        }
      }
      return max + BigInt(1);
    },

    async findTxBySignature(signature) {
      const row = await txs.findBySignature(signature);
      return row ? mapTx(row) : null;
    },

    async insertTx(entry: NewTxLog) {
      const row = await txs.insert({
        signature: entry.signature,
        kind: entry.kind,
        entityType: entry.entityType,
        entityId: entry.entityId,
        actorUserId: entry.actorUserId,
        slot: entry.slot,
        status: entry.status,
        event: entry.event as Record<string, unknown> | null,
        verifiedAt: entry.verifiedAt,
      });
      return mapTx(row);
    },

    async upsertTx(entry: NewTxLog) {
      const row = await txs.upsert({
        signature: entry.signature,
        kind: entry.kind,
        entityType: entry.entityType,
        entityId: entry.entityId,
        actorUserId: entry.actorUserId,
        slot: entry.slot,
        status: entry.status,
        event: entry.event as Record<string, unknown> | null,
        verifiedAt: entry.verifiedAt,
      });
      return mapTx(row);
    },

    async listTxByEntity(entityId) {
      return (await txs.listByEntity(entityId)).map(mapTx);
    },
  };
}
