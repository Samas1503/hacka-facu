import type { DocReview, DocType } from "@consorcios/shared/domain";

// Puerto de persistencia de documentos (base-de-datos.md §4: company_documents).
// TODO(#6): adaptador Drizzle sobre @consorcios/db/repos.

export interface DocumentRecord {
  id: string;
  companyId: string;
  docType: DocType;
  /** Ruta en el Blob privado (docs/{companyId}/{uuid}.bin). Nunca sale por la API. */
  blobPath: string;
  /** AES-GCM, base64. Nunca salen por la API. */
  iv: string;
  authTag: string;
  fileSha256: string;
  /** Hex de 16 bytes. */
  salt: string;
  saltedHash: string;
  sizeBytes: number;
  /** Fechas `YYYY-MM-DD`. */
  issuedAt: string;
  expiresAt: string;
  review: DocReview;
  reviewedBy: string | null;
  reviewedAt: Date | null;
  /** Consentimiento Ley 25.326 al subir. */
  consentAt: Date;
  uploadedBy: string;
  createdAt: Date;
  deletedAt: Date | null;
}

export type NewDocument = Omit<
  DocumentRecord,
  "id" | "createdAt" | "deletedAt" | "reviewedBy" | "reviewedAt" | "review"
> & { id?: string; review?: DocReview };

export interface DocumentsStore {
  create(data: NewDocument): Promise<DocumentRecord>;
  /** No devuelve documentos borrados (soft delete). */
  findById(id: string): Promise<DocumentRecord | null>;
  /** Sin borrados, ordenado por createdAt ASC. */
  listByCompany(companyId: string): Promise<DocumentRecord[]>;
  /** review = APPROVED, sin borrar y expiresAt >= fecha de `now`. */
  listActiveApprovedByCompany(
    companyId: string,
    now: Date,
  ): Promise<DocumentRecord[]>;
  softDelete(id: string): Promise<void>;
  /** Revisión del attester (#16). `null` si no existe. */
  updateReview(
    id: string,
    patch: { review: DocReview; reviewedBy?: string | null; reviewedAt?: Date },
  ): Promise<DocumentRecord | null>;
}
