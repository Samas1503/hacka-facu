import type {
  ContractApprovalRecord,
  ContractDraftRecord,
  ContractsStore,
  NewContractDraft,
  VoiceSummaryRecord,
} from "@/server/ports/contracts";

/** Implementación en memoria (tests y dev sin BD). */
export class InMemoryContractsStore implements ContractsStore {
  private readonly drafts = new Map<string, ContractDraftRecord>();
  private readonly approvals = new Map<string, ContractApprovalRecord[]>();
  private readonly voice = new Map<string, VoiceSummaryRecord>();

  async createDraft(data: NewContractDraft): Promise<ContractDraftRecord> {
    const id = data.id ?? crypto.randomUUID();
    const record: ContractDraftRecord = {
      id,
      consortiumId: data.consortiumId,
      version: data.version,
      contentMd: data.contentMd,
      pdfBlobPath: data.pdfBlobPath ?? null,
      sha256: data.sha256 ?? null,
      aiModel: data.aiModel ?? null,
      promptVersion: data.promptVersion ?? null,
      frozen: data.frozen ?? false,
      createdBy: data.createdBy ?? null,
      createdAt: new Date(),
    };
    this.drafts.set(id, record);
    this.approvals.set(id, []);
    return cloneDraft(record);
  }

  async findDraft(
    consortiumId: string,
    version?: number,
  ): Promise<ContractDraftRecord | null> {
    const rows = [...this.drafts.values()].filter(
      (d) => d.consortiumId === consortiumId,
    );
    if (version !== undefined) {
      const hit = rows.find((d) => d.version === version);
      return hit ? cloneDraft(hit) : null;
    }
    if (rows.length === 0) return null;
    rows.sort((a, b) => b.version - a.version);
    return cloneDraft(rows[0]);
  }

  async findDraftById(id: string): Promise<ContractDraftRecord | null> {
    const d = this.drafts.get(id);
    return d ? cloneDraft(d) : null;
  }

  async listDrafts(consortiumId: string): Promise<ContractDraftRecord[]> {
    return [...this.drafts.values()]
      .filter((d) => d.consortiumId === consortiumId)
      .sort((a, b) => a.version - b.version)
      .map(cloneDraft);
  }

  async approve(
    draftId: string,
    companyId: string,
    userId: string,
  ): Promise<ContractApprovalRecord> {
    const list = this.approvals.get(draftId) ?? [];
    const idx = list.findIndex((a) => a.companyId === companyId);
    const row: ContractApprovalRecord = {
      draftId,
      companyId,
      userId,
      approvedAt: new Date(),
    };
    if (idx >= 0) list[idx] = row;
    else list.push(row);
    this.approvals.set(draftId, list);
    return structuredClone(row);
  }

  async listApprovals(draftId: string): Promise<ContractApprovalRecord[]> {
    return (this.approvals.get(draftId) ?? []).map((a) => structuredClone(a));
  }

  async clearApprovals(draftId: string): Promise<void> {
    this.approvals.set(draftId, []);
  }

  async freeze(draftId: string): Promise<ContractDraftRecord | null> {
    const d = this.drafts.get(draftId);
    if (!d) return null;
    const next = { ...d, frozen: true };
    this.drafts.set(draftId, next);
    return cloneDraft(next);
  }

  async getVoiceSummary(
    consortiumId: string,
    contractHash: string,
  ): Promise<VoiceSummaryRecord | null> {
    const row = this.voice.get(voiceKey(consortiumId, contractHash));
    return row ? structuredClone(row) : null;
  }

  async putVoiceSummary(
    consortiumId: string,
    contractHash: string,
    blobPath: string,
  ): Promise<VoiceSummaryRecord> {
    const row: VoiceSummaryRecord = {
      consortiumId,
      contractHash,
      blobPath,
      createdAt: new Date(),
    };
    this.voice.set(voiceKey(consortiumId, contractHash), row);
    return structuredClone(row);
  }
}

function voiceKey(consortiumId: string, contractHash: string): string {
  return `${consortiumId}:${contractHash}`;
}

function cloneDraft(d: ContractDraftRecord): ContractDraftRecord {
  return structuredClone(d);
}
