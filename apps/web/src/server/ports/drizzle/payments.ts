import "server-only";

import { paymentsRepo, type DbOrTx, type Payment } from "@hacka/db/repos";

import type {
  ConfirmPaymentData,
  ExpenseRecord,
  NewPreparedPayment,
  PaymentRecord,
  PaymentsStore,
  PaymentWithShares,
} from "@/server/ports/payments";

function toRecord(row: Payment): PaymentRecord {
  return {
    id: row.id,
    consortiumId: row.consortiumId,
    reference: row.reference,
    referenceHash: row.referenceHash,
    amount: row.amount,
    feeAmount: row.feeAmount,
    reserveAmount: row.reserveAmount,
    payerWallet: row.payerWallet,
    status: row.status,
    txSignature: row.txSignature,
    confirmedAt: row.confirmedAt,
    createdAt: row.createdAt,
  };
}

/** Adaptador Drizzle del puerto PaymentsStore sobre paymentsRepo. */
export class DrizzlePaymentsStore implements PaymentsStore {
  private readonly repo;

  constructor(db: DbOrTx) {
    this.repo = paymentsRepo(db);
  }

  async createPrepared(input: NewPreparedPayment): Promise<PaymentRecord> {
    const existing = await this.repo.findByConsortiumAndRefHash(
      input.consortiumId,
      input.referenceHash,
    );
    if (existing) {
      if (existing.status === "CONFIRMED") {
        throw new Error("payments: (consortium_id, reference_hash) ya confirmado");
      }
      const row = await this.repo.update(existing.id, {
        reference: input.reference,
        amount: input.amount,
        feeAmount: input.feeAmount,
        reserveAmount: input.reserveAmount,
        payerWallet: input.payerWallet,
        status: "PREPARED",
      });
      return toRecord(row!);
    }
    return toRecord(await this.repo.create({ ...input, status: "PREPARED" }));
  }

  async findById(id: string): Promise<PaymentRecord | null> {
    const row = await this.repo.findById(id);
    return row ? toRecord(row) : null;
  }

  async findByTxSignature(txSignature: string): Promise<PaymentRecord | null> {
    const row = await this.repo.findByTxSignature(txSignature);
    return row ? toRecord(row) : null;
  }

  async findByConsortiumAndRefHash(
    consortiumId: string,
    referenceHash: string,
  ): Promise<PaymentRecord | null> {
    const row = await this.repo.findByConsortiumAndRefHash(consortiumId, referenceHash);
    return row ? toRecord(row) : null;
  }

  async listByConsortium(consortiumId: string): Promise<PaymentWithShares[]> {
    const rows = await this.repo.listByConsortium(consortiumId);
    rows.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
    return Promise.all(rows.map((r) => this.withShares(toRecord(r))));
  }

  async confirm(
    paymentId: string,
    data: ConfirmPaymentData,
  ): Promise<PaymentWithShares | null> {
    const { shares, ...input } = data;
    const row = await this.repo.confirmWithShares(paymentId, input, shares);
    return row ? this.withShares(toRecord(row)) : null;
  }

  async listExpenses(consortiumId: string): Promise<ExpenseRecord[]> {
    const rows = await this.repo.listExpensesByConsortium(consortiumId);
    return rows.map((e) => ({
      id: e.id,
      consortiumId: e.consortiumId,
      payeeWallet: e.payeeWallet,
      amount: e.amount,
      reference: e.reference,
      referenceHash: e.referenceHash,
      txSignature: e.txSignature,
      paidAt: e.paidAt,
    }));
  }

  private async withShares(p: PaymentRecord): Promise<PaymentWithShares> {
    const shares = await this.repo.listSharesByPayment(p.id);
    return {
      ...p,
      shares: shares.map((s) => ({
        paymentId: s.paymentId,
        companyId: s.companyId,
        memberWallet: s.memberWallet,
        amount: s.amount,
      })),
    };
  }
}
