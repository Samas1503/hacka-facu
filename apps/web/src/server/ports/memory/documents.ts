import type {
  DocumentRecord,
  DocumentsStore,
  NewDocument,
} from "@/server/ports/documents";

/** Implementación en memoria (tests y dev sin BD). TODO(#6): adaptador Drizzle. */
export class InMemoryDocumentsStore implements DocumentsStore {
  private readonly docs = new Map<string, DocumentRecord>();

  async create(data: NewDocument): Promise<DocumentRecord> {
    const record: DocumentRecord = {
      ...data,
      id: data.id ?? crypto.randomUUID(),
      review: data.review ?? "PENDING",
      reviewedBy: null,
      reviewedAt: null,
      createdAt: new Date(),
      deletedAt: null,
    };
    this.docs.set(record.id, record);
    return structuredClone(record);
  }

  async findById(id: string): Promise<DocumentRecord | null> {
    const d = this.docs.get(id);
    return d && !d.deletedAt ? structuredClone(d) : null;
  }

  async listByCompany(companyId: string): Promise<DocumentRecord[]> {
    return [...this.docs.values()]
      .filter((d) => d.companyId === companyId && !d.deletedAt)
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
      .map((d) => structuredClone(d));
  }

  async listActiveApprovedByCompany(
    companyId: string,
    now: Date,
  ): Promise<DocumentRecord[]> {
    const today = now.toISOString().slice(0, 10);
    return (await this.listByCompany(companyId)).filter(
      (d) => d.review === "APPROVED" && d.expiresAt >= today,
    );
  }

  async softDelete(id: string): Promise<void> {
    const d = this.docs.get(id);
    if (d && !d.deletedAt) d.deletedAt = new Date();
  }

  async updateReview(
    id: string,
    patch: {
      review: DocumentRecord["review"];
      reviewedBy?: string | null;
      reviewedAt?: Date;
    },
  ): Promise<DocumentRecord | null> {
    const d = this.docs.get(id);
    if (!d || d.deletedAt) return null;
    d.review = patch.review;
    d.reviewedBy = patch.reviewedBy ?? null;
    d.reviewedAt = patch.reviewedAt ?? new Date();
    return structuredClone(d);
  }

  /** Solo tests/seed: simula la revisión del attester (#16). */
  async setReview(
    id: string,
    review: DocumentRecord["review"],
    reviewedBy: string | null = null,
  ): Promise<void> {
    const d = this.docs.get(id);
    if (!d) return;
    d.review = review;
    d.reviewedBy = reviewedBy;
    d.reviewedAt = new Date();
  }
}
