import "server-only";

import {
  documentsRepo,
  type CompanyDocument,
  type DbOrTx,
} from "@hacka/db/repos";

import type {
  DocumentRecord,
  DocumentsStore,
  NewDocument,
} from "@/server/ports/documents";
import type { DocReview } from "@hacka/shared/domain";

function toRecord(row: CompanyDocument): DocumentRecord {
  return {
    id: row.id,
    companyId: row.companyId,
    docType: row.docType,
    blobPath: row.blobPath,
    iv: row.iv,
    authTag: row.authTag,
    fileSha256: row.fileSha256,
    salt: row.salt,
    saltedHash: row.saltedHash,
    sizeBytes: row.sizeBytes,
    issuedAt: row.issuedAt ?? "",
    expiresAt: row.expiresAt ?? "",
    review: row.review,
    reviewedBy: row.reviewedBy,
    reviewedAt: row.reviewedAt,
    consentAt: row.consentAt,
    uploadedBy: row.uploadedBy ?? "",
    createdAt: row.createdAt,
    deletedAt: row.deletedAt,
  };
}

/** Adaptador Drizzle del puerto DocumentsStore sobre company_documents. */
export class DrizzleDocumentsStore implements DocumentsStore {
  private readonly repo;

  constructor(db: DbOrTx) {
    this.repo = documentsRepo(db);
  }

  async create(data: NewDocument): Promise<DocumentRecord> {
    const { review, ...rest } = data;
    const row = await this.repo.create({
      ...rest,
      ...(review ? { review } : {}),
    });
    return toRecord(row);
  }

  async findById(id: string): Promise<DocumentRecord | null> {
    const row = await this.repo.findById(id);
    return row ? toRecord(row) : null;
  }

  async listByCompany(companyId: string): Promise<DocumentRecord[]> {
    const rows = await this.repo.listByCompany(companyId);
    return rows.map(toRecord);
  }

  async listActiveApprovedByCompany(
    companyId: string,
    now: Date,
  ): Promise<DocumentRecord[]> {
    const rows = await this.repo.listActiveApprovedByCompany(companyId, now);
    return rows.map(toRecord);
  }

  async softDelete(id: string): Promise<void> {
    await this.repo.softDelete(id);
  }

  async updateReview(
    id: string,
    patch: {
      review: DocReview;
      reviewedBy?: string | null;
      reviewedAt?: Date;
    },
  ): Promise<DocumentRecord | null> {
    const row = await this.repo.updateReview(id, patch);
    return row ? toRecord(row) : null;
  }
}
