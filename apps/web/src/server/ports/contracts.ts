/** Persistencia de contract_drafts, contract_approvals y voice_summaries (base-de-datos.md §4). */

export interface ContractDraftRecord {
  id: string;
  consortiumId: string;
  version: number;
  contentMd: string;
  pdfBlobPath: string | null;
  sha256: string | null;
  aiModel: string | null;
  promptVersion: string | null;
  frozen: boolean;
  createdBy: string | null;
  createdAt: Date;
}

export type NewContractDraft = {
  consortiumId: string;
  version: number;
  contentMd: string;
  pdfBlobPath?: string | null;
  sha256?: string | null;
  aiModel?: string | null;
  promptVersion?: string | null;
  frozen?: boolean;
  createdBy?: string | null;
  id?: string;
};

export interface ContractApprovalRecord {
  draftId: string;
  companyId: string;
  userId: string | null;
  approvedAt: Date;
}

export interface VoiceSummaryRecord {
  consortiumId: string;
  contractHash: string;
  blobPath: string;
  createdAt: Date;
}

export interface ContractsStore {
  /** Crea un draft; el caller pasa la versión (incremental). */
  createDraft(data: NewContractDraft): Promise<ContractDraftRecord>;
  /** Última versión si `version` no se indica. */
  findDraft(
    consortiumId: string,
    version?: number,
  ): Promise<ContractDraftRecord | null>;
  findDraftById(id: string): Promise<ContractDraftRecord | null>;
  listDrafts(consortiumId: string): Promise<ContractDraftRecord[]>;
  approve(
    draftId: string,
    companyId: string,
    userId: string,
  ): Promise<ContractApprovalRecord>;
  listApprovals(draftId: string): Promise<ContractApprovalRecord[]>;
  /** Borra todas las aprobaciones de un draft (nueva versión / update del consorcio). */
  clearApprovals(draftId: string): Promise<void>;
  freeze(draftId: string): Promise<ContractDraftRecord | null>;
  getVoiceSummary(
    consortiumId: string,
    contractHash: string,
  ): Promise<VoiceSummaryRecord | null>;
  putVoiceSummary(
    consortiumId: string,
    contractHash: string,
    blobPath: string,
  ): Promise<VoiceSummaryRecord>;
}
