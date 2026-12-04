import type { TenderRequirements } from "@consorcios/shared/domain";

// Puerto de persistencia de licitaciones (base-de-datos.md §4: tenders).

export interface TenderRecord {
  id: string;
  title: string;
  miningCompany: string | null;
  sourceUrl: string | null;
  pdfBlobPath: string | null;
  rawTextBlobPath: string | null;
  requirements: TenderRequirements;
  deadline: Date | null;
  requiredLocalBps: number;
  aiModel: string | null;
  createdBy: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export type NewTender = Omit<TenderRecord, "id" | "createdAt" | "updatedAt">;

export type TenderPatch = Partial<
  Pick<
    TenderRecord,
    | "title"
    | "miningCompany"
    | "requirements"
    | "deadline"
    | "requiredLocalBps"
    | "aiModel"
  >
>;

export interface TenderListInput {
  /** Búsqueda por título o comitente (case-insensitive). */
  q?: string;
  limit: number;
  /** id del último ítem de la página anterior. */
  cursor?: string;
}

export interface TenderPage {
  items: TenderRecord[];
  nextCursor: string | null;
}

export interface TendersStore {
  create(data: NewTender): Promise<TenderRecord>;
  findById(id: string): Promise<TenderRecord | null>;
  /** Ordenado por createdAt DESC, id DESC (más nuevas primero). */
  list(input: TenderListInput): Promise<TenderPage>;
  update(id: string, patch: TenderPatch): Promise<TenderRecord | null>;
}

export class InvalidCursorError extends Error {
  constructor() {
    super("Cursor inválido");
    this.name = "InvalidCursorError";
  }
}

/** Filtro + orden + paginación por cursor compartido por los adaptadores. */
export function paginateTenders(
  all: TenderRecord[],
  { q, limit, cursor }: TenderListInput,
): TenderPage {
  const needle = q?.trim().toLowerCase();
  const sorted = all
    .filter((t) =>
      needle
        ? t.title.toLowerCase().includes(needle) ||
          (t.miningCompany ?? "").toLowerCase().includes(needle)
        : true,
    )
    .sort(
      (a, b) =>
        b.createdAt.getTime() - a.createdAt.getTime() ||
        (a.id < b.id ? 1 : a.id > b.id ? -1 : 0),
    );

  let start = 0;
  if (cursor) {
    const idx = sorted.findIndex((t) => t.id === cursor);
    if (idx === -1) throw new InvalidCursorError();
    start = idx + 1;
  }
  const items = sorted.slice(start, start + limit);
  const hasMore = start + limit < sorted.length;
  return {
    items,
    nextCursor: hasMore && items.length > 0 ? items[items.length - 1].id : null,
  };
}
