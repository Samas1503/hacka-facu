import type { PaymentStatus } from "@consorcios/shared/domain";

// Puerto de cobros (base-de-datos.md §4: payments, payment_shares, expenses).

export interface PaymentRecord {
  id: string;
  consortiumId: string;
  reference: string;
  referenceHash: string;
  amount: bigint;
  feeAmount: bigint;
  reserveAmount: bigint;
  payerWallet: string;
  status: PaymentStatus;
  txSignature: string | null;
  confirmedAt: Date | null;
  createdAt: Date;
}

export interface PaymentShareRecord {
  paymentId: string;
  companyId: string;
  memberWallet: string;
  amount: bigint;
}

export type PaymentWithShares = PaymentRecord & { shares: PaymentShareRecord[] };

export interface ExpenseRecord {
  id: string;
  consortiumId: string;
  payeeWallet: string;
  amount: bigint;
  reference: string;
  referenceHash: string;
  txSignature: string;
  paidAt: Date;
}

export interface NewPreparedPayment {
  consortiumId: string;
  reference: string;
  referenceHash: string;
  amount: bigint;
  feeAmount: bigint;
  reserveAmount: bigint;
  payerWallet: string;
}

export interface ConfirmPaymentData {
  txSignature: string;
  amount: bigint;
  feeAmount: bigint;
  reserveAmount: bigint;
  confirmedAt?: Date;
  shares: Array<Pick<PaymentShareRecord, "companyId" | "memberWallet" | "amount">>;
}

export interface PaymentsStore {
  /**
   * Guarda un pago PREPARED. Si ya existe uno no confirmado con el mismo
   * (consortiumId, referenceHash), lo re-prepara (pisa monto, fee, payer).
   * Nunca pisa uno CONFIRMED (el service lo chequea antes → 409).
   */
  createPrepared(input: NewPreparedPayment): Promise<PaymentRecord>;
  findById(id: string): Promise<PaymentRecord | null>;
  findByTxSignature(txSignature: string): Promise<PaymentRecord | null>;
  findByConsortiumAndRefHash(
    consortiumId: string,
    referenceHash: string,
  ): Promise<PaymentRecord | null>;
  /** Ordenado por createdAt ASC. */
  listByConsortium(consortiumId: string): Promise<PaymentWithShares[]>;
  /**
   * Pasa a CONFIRMED y guarda las shares de forma atómica. Si ya estaba
   * CONFIRMED no cambia nada. Devuelve el pago con shares.
   */
  confirm(paymentId: string, data: ConfirmPaymentData): Promise<PaymentWithShares | null>;
  listExpenses(consortiumId: string): Promise<ExpenseRecord[]>;
}
