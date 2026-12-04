import "server-only";

import { randomBytes } from "node:crypto";
import { AppError } from "@/server/errors";
import { docPath, type StorageService } from "@/server/integrations/storage";
import type { CompaniesStore } from "@/server/ports/companies";
import type { DocumentRecord, DocumentsStore } from "@/server/ports/documents";
import type { CryptoService } from "@/server/services/crypto.service";
import type { Actor } from "@/server/services/company.service";
import { MAX_DOCUMENT_BYTES, type DocumentMeta } from "@hacka/shared/api/documents";
import type { DocType } from "@hacka/shared/domain";
import { fileSha256, rootHash, saltedHash, toHex } from "@hacka/shared/hashing";

export type DocumentStorage = Pick<StorageService, "putPrivate" | "get" | "delete">;
export type DocumentCrypto = Pick<CryptoService, "encrypt" | "decrypt">;

export interface UploadFile {
  bytes: Uint8Array;
  /** Nombre original: no se persiste (sin PII en Blob ni BD). */
  name: string;
  type: string;
}

export interface UploadMeta {
  docType: DocType;
  issuedAt: string; // YYYY-MM-DD
  expiresAt: string; // YYYY-MM-DD
  consent: boolean;
}

export interface DownloadedDocument {
  bytes: Uint8Array;
  contentType: "application/pdf";
  fileName: string;
  sizeBytes: number;
}

const PDF_MAGIC = [0x25, 0x50, 0x44, 0x46, 0x2d]; // "%PDF-"
const SALT_BYTES = 16;

function isPdf(bytes: Uint8Array): boolean {
  return (
    bytes.length >= PDF_MAGIC.length &&
    PDF_MAGIC.every((b, i) => bytes[i] === b)
  );
}

export function toMeta(d: DocumentRecord): DocumentMeta {
  return {
    id: d.id,
    companyId: d.companyId,
    docType: d.docType,
    sizeBytes: d.sizeBytes,
    fileSha256: d.fileSha256,
    issuedAt: d.issuedAt,
    expiresAt: d.expiresAt,
    review: d.review,
    createdAt: d.createdAt.toISOString(),
  };
}

/**
 * Documentos KYB cifrados (clases.md §2 DocumentService · seguridad.md §4–§5).
 * PDF ≤ 4 MB → sha256 + salt → AES-256-GCM → Blob privado con ruta UUID.
 */
export class DocumentService {
  constructor(
    private readonly docs: DocumentsStore,
    private readonly companies: CompaniesStore,
    private readonly crypto: DocumentCrypto,
    private readonly storage: DocumentStorage,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async upload(
    companyId: string,
    file: UploadFile,
    meta: UploadMeta,
    actor: Actor,
  ): Promise<DocumentMeta> {
    await this.requireCompany(companyId);
    if (!(await this.companies.isMember(companyId, actor.userId))) {
      throw new AppError("FORBIDDEN", "No sos miembro de la empresa");
    }

    if (meta.consent !== true) {
      throw new AppError("VALIDATION", "Se requiere consentimiento", 400, {
        issues: [{ path: ["consent"], message: "Se requiere consentimiento" }],
      });
    }
    if (file.bytes.length === 0) {
      throw new AppError("VALIDATION", "Archivo vacío");
    }
    if (file.bytes.length > MAX_DOCUMENT_BYTES) {
      throw new AppError("VALIDATION", "El archivo supera los 4 MB", 400, {
        maxBytes: MAX_DOCUMENT_BYTES,
      });
    }
    if (!isPdf(file.bytes)) {
      throw new AppError("VALIDATION", "Solo se aceptan archivos PDF");
    }
    if (meta.expiresAt < meta.issuedAt) {
      throw new AppError(
        "VALIDATION",
        "La fecha de vencimiento es anterior a la de emisión",
      );
    }

    const sha = await fileSha256(file.bytes);
    const salt = new Uint8Array(randomBytes(SALT_BYTES));
    const salted = await saltedHash(salt, sha);
    const encrypted = this.crypto.encrypt(file.bytes);
    const path = docPath(companyId);

    await this.storage.putPrivate(
      path,
      encrypted.ciphertext,
      "application/octet-stream",
    );

    try {
      const record = await this.docs.create({
        companyId,
        docType: meta.docType,
        blobPath: path,
        iv: encrypted.iv,
        authTag: encrypted.authTag,
        fileSha256: sha,
        salt: toHex(salt),
        saltedHash: salted,
        sizeBytes: file.bytes.length,
        issuedAt: meta.issuedAt,
        expiresAt: meta.expiresAt,
        review: "PENDING",
        consentAt: this.now(),
        uploadedBy: actor.userId,
      });
      return toMeta(record);
    } catch (err) {
      // No dejar blobs huérfanos si falla la BD.
      await this.storage.delete(path).catch(() => undefined);
      throw err;
    }
  }

  /** Solo metadatos (sin iv/authTag/blobPath/salt). Miembros o attester. */
  async list(companyId: string, actor: Actor): Promise<DocumentMeta[]> {
    await this.requireCompany(companyId);
    await this.assertCanRead(companyId, actor);
    return (await this.docs.listByCompany(companyId)).map(toMeta);
  }

  /** Descarga del Blob y descifra. Miembros de la empresa o attester. */
  async download(docId: string, actor: Actor): Promise<DownloadedDocument> {
    const doc = await this.docs.findById(docId);
    if (!doc) {
      throw new AppError("NOT_FOUND", "Documento no encontrado");
    }
    await this.assertCanRead(doc.companyId, actor);

    const ciphertext = await this.storage.get(doc.blobPath);
    let bytes: Uint8Array;
    try {
      bytes = this.crypto.decrypt({
        ciphertext,
        iv: doc.iv,
        authTag: doc.authTag,
      });
    } catch {
      throw new AppError("INTERNAL", "No se pudo descifrar el documento");
    }
    if ((await fileSha256(bytes)) !== doc.fileSha256) {
      throw new AppError("INTERNAL", "Integridad del documento comprometida");
    }

    return {
      bytes,
      contentType: "application/pdf",
      fileName: `${doc.docType.toLowerCase()}-${doc.id}.pdf`,
      sizeBytes: bytes.length,
    };
  }

  /** rootHash de los docs vigentes y aprobados; `null` si no hay ninguno. */
  async currentRootHash(companyId: string): Promise<string | null> {
    const docs = await this.docs.listActiveApprovedByCompany(
      companyId,
      this.now(),
    );
    if (docs.length === 0) return null;
    return rootHash(
      docs.map((d) => ({ docType: d.docType, id: d.id, saltedHash: d.saltedHash })),
    );
  }

  private async assertCanRead(companyId: string, actor: Actor): Promise<void> {
    if (actor.role === "attester") return;
    if (!(await this.companies.isMember(companyId, actor.userId))) {
      throw new AppError("FORBIDDEN", "No sos miembro de la empresa");
    }
  }

  private async requireCompany(companyId: string): Promise<void> {
    if (!(await this.companies.findById(companyId))) {
      throw new AppError("NOT_FOUND", "Empresa no encontrada");
    }
  }
}
