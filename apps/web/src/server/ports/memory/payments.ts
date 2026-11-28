import type {
  ConfirmPaymentData,
  ExpenseRecord,
  NewPreparedPayment,
  PaymentRecord,
  PaymentShareRecord,
  PaymentsStore,
  PaymentWithShares,
} from "@/server/ports/payments";

/** Adaptador en memoria para dev y tests. */
export class InMemoryPaymentsStore implements PaymentsStore {
  private readonly payments = new Map<string, PaymentRecord>();
  private readonly shares = new Map<string, PaymentShareRecord[]>();
  private readonly expenses: ExpenseRecord[] = [];

  async createPrepared(input: NewPreparedPayment): Promise<PaymentRecord> {
    const existing = await this.findByConsortiumAndRefHash(
      input.consortiumId,
      input.referenceHash,
    );
    if (existing && existing.status === "CONFIRMED") {
      throw new Error("payments: (consortium_id, reference_hash) ya confirmado");
    }
    const record: PaymentRecord = existing
      ? { ...existing, ...input, status: "PREPARED" }
      : {
          id: crypto.randomUUID(),
          ...input,
          status: "PREPARED",
          txSignature: null,
          confirmedAt: null,
          createdAt: new Date(),
        };
    this.payments.set(record.id, record);
    return { ...record };
  }

  async findById(id: string): Promise<PaymentRecord | null> {
    const p = this.payments.get(id);
    return p ? { ...p } : null;
  }

  async findByTxSignature(txSignature: string): Promise<PaymentRecord | null> {
    for (const p of this.payments.values()) {
      if (p.txSignature === txSignature) return { ...p };
    }
    return null;
  }

  async findByConsortiumAndRefHash(
    consortiumId: string,
    referenceHash: string,
  ): Promise<PaymentRecord | null> {
    for (const p of this.payments.values()) {
      if (p.consortiumId === consortiumId && p.referenceHash === referenceHash) {
        return { ...p };
      }
    }
    return null;
  }

  async listByConsortium(consortiumId: string): Promise<PaymentWithShares[]> {
    return [...this.payments.values()]
      .filter((p) => p.consortiumId === consortiumId)
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
      .map((p) => this.withShares(p));
  }

  async confirm(
    paymentId: string,
    data: ConfirmPaymentData,
  ): Promise<PaymentWithShares | null> {
    const p = this.payments.get(paymentId);
    if (!p) return null;
    if (p.status !== "CONFIRMED") {
      if (data.txSignature && (await this.findByTxSignature(data.txSignature))) {
        throw new Error("payments: tx_signature duplicada");
      }
      const updated: PaymentRecord = {
        ...p,
        status: "CONFIRMED",
        txSignature: data.txSignature,
        amount: data.amount,
        feeAmount: data.feeAmount,
        reserveAmount: data.reserveAmount,
        confirmedAt: data.confirmedAt ?? new Date(),
      };
      this.payments.set(paymentId, updated);
      this.shares.set(
        paymentId,
        data.shares.map((s) => ({ paymentId, ...s })),
      );
    }
    return this.withShares(this.payments.get(paymentId)!);
  }

  async listExpenses(consortiumId: string): Promise<ExpenseRecord[]> {
    return this.expenses.filter((e) => e.consortiumId === consortiumId);
  }

  /** Helper de tests (P1, cascada): los gastos los escribe tx/confirm. */
  seedExpense(expense: ExpenseRecord): void {
    this.expenses.push(expense);
  }

  private withShares(p: PaymentRecord): PaymentWithShares {
    return {
      ...p,
      shares: (this.shares.get(p.id) ?? []).map((s) => ({ ...s })),
    };
  }
}
