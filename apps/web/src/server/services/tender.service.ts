import "server-only";

import type { AiService } from "@/server/ai/ai.service";
import { FALLBACK_MODEL } from "@/server/ai/ai.service";
import { AppError } from "@/server/errors";
import { ScraperError, type ScraperService } from "@/server/integrations/firecrawl";
import type { StorageService } from "@/server/integrations/storage";
import { extractPdfText } from "@/server/pdf/pdf-text";
import {
  InvalidCursorError,
  type TenderRecord,
  type TendersStore,
} from "@/server/ports/tenders";
import type { Actor } from "@/server/services/company.service";
import {
  MAX_TENDER_PDF_BYTES,
  type TenderDetail,
  type TenderSummary,
  type UpdateTenderRequest,
} from "@hacka/shared/api/tenders";
import { TenderRequirementsSchema, type TenderRequirements } from "@hacka/shared/domain";

// TenderService (clases.md §2): pliego por URL (Firecrawl) o PDF → IA → tenders.

export type TenderScraper = Pick<ScraperService, "scrape">;
export type TenderAi = Pick<AiService, "extractRequirements">;
export type TenderStorage = Pick<StorageService, "putPrivate">;

export interface TenderUploadFile {
  bytes: Uint8Array;
  /** Nombre original: no se persiste (rutas UUID, sin PII). */
  name: string;
}

export interface ListTendersInput {
  q?: string;
  limit?: number;
  cursor?: string;
}

const PDF_MAGIC = [0x25, 0x50, 0x44, 0x46, 0x2d]; // "%PDF-"
const DEFAULT_LIMIT = 20;
const UNTITLED = "Licitación sin título";
export const UPLOAD_PDF_HINT =
  "No se pudo leer el pliego desde la URL: subí el PDF del pliego.";

function isPdf(bytes: Uint8Array): boolean {
  return PDF_MAGIC.every((b, i) => bytes[i] === b);
}

function toSummary(t: TenderRecord): TenderSummary {
  return {
    id: t.id,
    title: t.title,
    miningCompany: t.miningCompany ?? t.requirements.miningCompany,
    deadline: t.deadline ? t.deadline.toISOString() : null,
    requiredLocalBps: t.requiredLocalBps,
    estimatedAmountUsd: t.requirements.estimatedAmountUsd,
    aiModel: t.aiModel,
    aiFallback: t.aiModel === FALLBACK_MODEL,
    createdAt: t.createdAt.toISOString(),
    updatedAt: t.updatedAt.toISOString(),
  };
}

function toDetail(t: TenderRecord): TenderDetail {
  return {
    ...toSummary(t),
    sourceUrl: t.sourceUrl,
    hasPdf: Boolean(t.pdfBlobPath),
    requirements: t.requirements,
  };
}

/** Columnas derivadas de los requisitos (título, comitente, deadline, cupo local). */
function columnsFrom(req: TenderRequirements) {
  return {
    title: req.title.trim() || UNTITLED,
    miningCompany: req.miningCompany.trim() || null,
    deadline: req.deadline ? new Date(req.deadline) : null,
    requiredLocalBps: req.requiredLocalBps,
  };
}

export class TenderService {
  constructor(
    private readonly store: TendersStore,
    private readonly scraper: TenderScraper,
    private readonly ai: TenderAi,
    private readonly storage: TenderStorage,
  ) {}

  async createFromUrl(url: string, actor: Actor): Promise<TenderDetail> {
    let markdown: string;
    try {
      ({ markdown } = await this.scraper.scrape(url));
    } catch (err) {
      if (err instanceof ScraperError) {
        throw new AppError("VALIDATION", UPLOAD_PDF_HINT, 400, {
          reason: err.code,
        });
      }
      console.warn(
        "[TenderService] scrape falló:",
        err instanceof Error ? err.name : "unknown",
      );
      throw new AppError("VALIDATION", UPLOAD_PDF_HINT, 400, {
        reason: "UPSTREAM_ERROR",
      });
    }

    return this.extractAndSave(markdown, actor, {
      sourceUrl: url,
      pdfBlobPath: null,
      rawTextBlobPath: null,
    });
  }

  async createFromPdf(file: TenderUploadFile, actor: Actor): Promise<TenderDetail> {
    if (file.bytes.length === 0) {
      throw new AppError("VALIDATION", "El archivo está vacío");
    }
    if (file.bytes.length > MAX_TENDER_PDF_BYTES) {
      throw new AppError("VALIDATION", "El archivo supera los 4 MB", 400, {
        maxBytes: MAX_TENDER_PDF_BYTES,
      });
    }
    if (!isPdf(file.bytes)) {
      throw new AppError("VALIDATION", "El archivo no es un PDF válido");
    }

    let text: string;
    try {
      text = await extractPdfText(file.bytes);
    } catch {
      throw new AppError("VALIDATION", "No se pudo leer el PDF del pliego");
    }
    if (!text.trim()) {
      throw new AppError(
        "VALIDATION",
        "El PDF no tiene texto extraíble (¿es un escaneo?)",
      );
    }

    const blobId = crypto.randomUUID();
    const pdfBlobPath = `tenders/${blobId}.pdf`;
    const rawTextBlobPath = `tenders/${blobId}.txt`;
    await this.storage.putPrivate(pdfBlobPath, file.bytes, "application/pdf");
    await this.storage.putPrivate(
      rawTextBlobPath,
      new TextEncoder().encode(text),
      "text/plain; charset=utf-8",
    );

    return this.extractAndSave(text, actor, {
      sourceUrl: null,
      pdfBlobPath,
      rawTextBlobPath,
    });
  }

  private async extractAndSave(
    text: string,
    actor: Actor,
    source: Pick<TenderRecord, "sourceUrl" | "pdfBlobPath" | "rawTextBlobPath">,
  ): Promise<TenderDetail> {
    const { result, model } = await this.ai.extractRequirements(text);
    const requirements = TenderRequirementsSchema.parse(result);
    const created = await this.store.create({
      ...source,
      ...columnsFrom(requirements),
      requirements,
      aiModel: model,
      createdBy: actor.userId,
    });
    return toDetail(created);
  }

  async list(
    input: ListTendersInput = {},
  ): Promise<{ items: TenderSummary[]; nextCursor: string | null }> {
    try {
      const page = await this.store.list({
        q: input.q,
        cursor: input.cursor,
        limit: input.limit ?? DEFAULT_LIMIT,
      });
      return { items: page.items.map(toSummary), nextCursor: page.nextCursor };
    } catch (err) {
      if (err instanceof InvalidCursorError) {
        throw new AppError("VALIDATION", "Cursor inválido");
      }
      throw err;
    }
  }

  async get(id: string): Promise<TenderDetail> {
    return toDetail(await this.require(id));
  }

  /** El usuario corrige los requisitos extraídos (creador o attester). */
  async updateRequirements(
    id: string,
    patch: UpdateTenderRequest,
    actor: Actor,
  ): Promise<TenderDetail> {
    const tender = await this.require(id);
    if (
      tender.createdBy &&
      tender.createdBy !== actor.userId &&
      actor.role !== "attester"
    ) {
      throw new AppError("FORBIDDEN", "Solo quien cargó la licitación puede editarla");
    }

    const parsed = TenderRequirementsSchema.safeParse({
      ...tender.requirements,
      ...patch,
    });
    if (!parsed.success) {
      throw new AppError("VALIDATION", "Validación fallida", 400, {
        issues: parsed.error.issues,
      });
    }

    const updated = await this.store.update(id, {
      ...columnsFrom(parsed.data),
      requirements: parsed.data,
    });
    if (!updated) throw new AppError("NOT_FOUND", "Licitación no encontrada");
    return toDetail(updated);
  }

  private async require(id: string): Promise<TenderRecord> {
    const tender = await this.store.findById(id);
    if (!tender) throw new AppError("NOT_FOUND", "Licitación no encontrada");
    return tender;
  }
}
