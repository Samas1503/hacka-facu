import { z } from "zod";
import { DOC_REVIEW, DOC_TYPE } from "@/shared/domain";
import { Hash, IsoDate, Uuid } from "./common";

// POST /api/companies/:id/documents (multipart: file + fields)
// Schema de los campos del form (el archivo `file` se valida aparte:
// PDF por magic bytes `%PDF-`, ≤ 4 MB).
export const MAX_DOCUMENT_BYTES = 4 * 1024 * 1024;
export const UploadDocumentFields = z.object({
  docType: z.enum(DOC_TYPE),
  issuedAt: z.string().date(),
  expiresAt: z.string().date(),
  /** Checkbox Ley 25.326: el form debe mandar `consent=true`. */
  consent: z.literal("true", { message: "Se requiere consentimiento" }),
});
export type UploadDocumentFields = z.infer<typeof UploadDocumentFields>;

export const DocumentMeta = z.object({
  id: Uuid,
  companyId: Uuid,
  docType: z.enum(DOC_TYPE),
  sizeBytes: z.number().int().positive(),
  fileSha256: Hash,
  issuedAt: z.string().date(),
  expiresAt: z.string().date(),
  review: z.enum(DOC_REVIEW),
  createdAt: IsoDate,
});
export type DocumentMeta = z.infer<typeof DocumentMeta>;

export const UploadDocumentResponse = DocumentMeta;
export type UploadDocumentResponse = z.infer<typeof UploadDocumentResponse>;

// GET /api/companies/:id/documents
export const ListDocumentsResponse = z.object({
  items: z.array(DocumentMeta),
});
export type ListDocumentsResponse = z.infer<typeof ListDocumentsResponse>;

// GET /api/documents/:id/download — stream; respuesta metadata previa opcional
export const DocumentIdParams = z.object({
  id: Uuid,
});
export type DocumentIdParams = z.infer<typeof DocumentIdParams>;

export const DownloadDocumentMetaResponse = z.object({
  id: Uuid,
  contentType: z.literal("application/pdf"),
  sizeBytes: z.number().int().positive(),
  fileName: z.string(),
});
export type DownloadDocumentMetaResponse = z.infer<
  typeof DownloadDocumentMetaResponse
>;
