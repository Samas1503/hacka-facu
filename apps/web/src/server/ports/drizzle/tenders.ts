import "server-only";
import { tendersRepo, type Tender } from "@hacka/db/repos";
import type { DbOrTx } from "@hacka/db/repos";
import {
  paginateTenders,
  type NewTender,
  type TenderListInput,
  type TenderPage,
  type TenderPatch,
  type TenderRecord,
  type TendersStore,
} from "@/server/ports/tenders";
import {
  TenderRequirementsSchema,
  type TenderRequirements,
} from "@hacka/shared/domain";
import { getAppDb } from "./db";

/** jsonb: la BD no garantiza la forma (default `{}`); se revalida y completa al leer. */
function normalizeRequirements(row: Tender): TenderRequirements {
  const parsed = TenderRequirementsSchema.safeParse(row.requirements);
  if (parsed.success) return parsed.data;
  const r = row.requirements ?? {};
  return TenderRequirementsSchema.parse({
    title: r.title ?? row.title,
    miningCompany: r.miningCompany ?? row.miningCompany ?? "",
    deadline: r.deadline ?? row.deadline?.toISOString() ?? null,
    requiredLocalBps: r.requiredLocalBps ?? row.requiredLocalBps,
    minFleet: r.minFleet ?? { trucks: 0, machines: 0 },
    requiredCertifications: r.requiredCertifications ?? [],
    requiredExperienceYears: r.requiredExperienceYears ?? 0,
    requiredServices: r.requiredServices ?? [],
    bidGuaranteePct: r.bidGuaranteePct ?? null,
    estimatedAmountUsd: r.estimatedAmountUsd ?? null,
  });
}

function toRecord(row: Tender): TenderRecord {
  return {
    id: row.id,
    title: row.title,
    miningCompany: row.miningCompany,
    sourceUrl: row.sourceUrl,
    pdfBlobPath: row.pdfBlobPath,
    rawTextBlobPath: row.rawTextBlobPath,
    requirements: normalizeRequirements(row),
    deadline: row.deadline,
    requiredLocalBps: row.requiredLocalBps,
    aiModel: row.aiModel,
    createdBy: row.createdBy,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

/** Adaptador Drizzle sobre `tendersRepo` de @hacka/db/repos. */
export class DrizzleTendersStore implements TendersStore {
  constructor(private readonly db: () => DbOrTx = getAppDb) {}

  private repo() {
    return tendersRepo(this.db());
  }

  async create(data: NewTender): Promise<TenderRecord> {
    const row = await this.repo().create(data);
    return toRecord(row);
  }

  async findById(id: string): Promise<TenderRecord | null> {
    const row = await this.repo().findById(id);
    return row ? toRecord(row) : null;
  }

  async list(input: TenderListInput): Promise<TenderPage> {
    // tendersRepo.list() no filtra ni pagina: volumen chico (pliegos cargados a mano).
    const rows = await this.repo().list();
    return paginateTenders(rows.map(toRecord), input);
  }

  async update(id: string, patch: TenderPatch): Promise<TenderRecord | null> {
    const row = await this.repo().update(id, patch);
    return row ? toRecord(row) : null;
  }
}
