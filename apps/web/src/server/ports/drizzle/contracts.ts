import "server-only";

import { consortiaRepo } from "@hacka/db/repos";
import type {
  ContractApprovalRecord,
  ContractDraftRecord,
  ContractsStore,
  NewContractDraft,
  VoiceSummaryRecord,
} from "@/server/ports/contracts";
import { getAppDb } from "./db";

type DbDraft = Awaited<
  ReturnType<ReturnType<typeof consortiaRepo>["findDraftById"]>
>;
type DbApproval = Awaited<
  ReturnType<ReturnType<typeof consortiaRepo>["listApprovals"]>
>[number];
type DbVoice = Awaited<
  ReturnType<ReturnType<typeof consortiaRepo>["findVoiceSummary"]>
>;

function mapDraft(row: NonNullable<DbDraft>): ContractDraftRecord {
  return {
    id: row.id,
    consortiumId: row.consortiumId,
    version: row.version,
    contentMd: row.contentMd,
    pdfBlobPath: row.pdfBlobPath,
    sha256: row.sha256,
    aiModel: row.aiModel,
    promptVersion: row.promptVersion,
    frozen: row.frozen,
    createdBy: row.createdBy,
    createdAt: row.createdAt,
  };
}

function mapApproval(row: DbApproval): ContractApprovalRecord {
  return {
    draftId: row.draftId,
    companyId: row.companyId,
    userId: row.userId,
    approvedAt: row.approvedAt,
  };
}

function mapVoice(row: NonNullable<DbVoice>): VoiceSummaryRecord {
  return {
    consortiumId: row.consortiumId,
    contractHash: row.contractHash,
    blobPath: row.blobPath,
    createdAt: row.createdAt,
  };
}

/** Adaptador Drizzle sobre consortiaRepo (drafts/approvals/voice). */
export function drizzleContractsStore(): ContractsStore {
  const db = getAppDb();
  const repo = consortiaRepo(db);

  return {
    async createDraft(data: NewContractDraft) {
      const row = await repo.createDraft({
        id: data.id,
        consortiumId: data.consortiumId,
        version: data.version,
        contentMd: data.contentMd,
        pdfBlobPath: data.pdfBlobPath ?? null,
        sha256: data.sha256 ?? null,
        aiModel: data.aiModel ?? null,
        promptVersion: data.promptVersion ?? null,
        frozen: data.frozen ?? false,
        createdBy: data.createdBy ?? null,
      });
      return mapDraft(row);
    },

    async findDraft(consortiumId, version) {
      if (version !== undefined) {
        const row = await repo.findDraftByVersion(consortiumId, version);
        return row ? mapDraft(row) : null;
      }
      const rows = await repo.listDrafts(consortiumId);
      if (rows.length === 0) return null;
      rows.sort((a, b) => b.version - a.version);
      return mapDraft(rows[0]);
    },

    async findDraftById(id) {
      const row = await repo.findDraftById(id);
      return row ? mapDraft(row) : null;
    },

    async listDrafts(consortiumId) {
      const rows = await repo.listDrafts(consortiumId);
      return rows.sort((a, b) => a.version - b.version).map(mapDraft);
    },

    async approve(draftId, companyId, userId) {
      const row = await repo.approveDraft(draftId, companyId, userId);
      return mapApproval(row);
    },

    async listApprovals(draftId) {
      return (await repo.listApprovals(draftId)).map(mapApproval);
    },

    async clearApprovals(draftId) {
      await repo.clearApprovals(draftId);
    },

    async freeze(draftId) {
      const row = await repo.freezeDraft(draftId);
      return row ? mapDraft(row) : null;
    },

    async getVoiceSummary(consortiumId, contractHash) {
      const row = await repo.findVoiceSummary(consortiumId, contractHash);
      return row ? mapVoice(row) : null;
    },

    async putVoiceSummary(consortiumId, contractHash, blobPath) {
      const row = await repo.upsertVoiceSummary(
        consortiumId,
        contractHash,
        blobPath,
      );
      return mapVoice(row);
    },
  };
}
