import {
  paginateTenders,
  type NewTender,
  type TenderListInput,
  type TenderPage,
  type TenderPatch,
  type TenderRecord,
  type TendersStore,
} from "@/server/ports/tenders";

/** Implementación en memoria (tests y dev sin BD). */
export class InMemoryTendersStore implements TendersStore {
  private readonly tenders = new Map<string, TenderRecord>();

  async create(data: NewTender): Promise<TenderRecord> {
    const now = new Date();
    const record: TenderRecord = {
      ...structuredClone(data),
      id: crypto.randomUUID(),
      createdAt: now,
      updatedAt: now,
    };
    this.tenders.set(record.id, record);
    return structuredClone(record);
  }

  async findById(id: string): Promise<TenderRecord | null> {
    const t = this.tenders.get(id);
    return t ? structuredClone(t) : null;
  }

  async list(input: TenderListInput): Promise<TenderPage> {
    const page = paginateTenders([...this.tenders.values()], input);
    return { ...page, items: page.items.map((t) => structuredClone(t)) };
  }

  async update(id: string, patch: TenderPatch): Promise<TenderRecord | null> {
    const t = this.tenders.get(id);
    if (!t) return null;
    const defined = Object.fromEntries(
      Object.entries(patch).filter(([, v]) => v !== undefined),
    ) as TenderPatch;
    const next: TenderRecord = {
      ...t,
      ...structuredClone(defined),
      updatedAt: new Date(),
    };
    this.tenders.set(id, next);
    return structuredClone(next);
  }
}
