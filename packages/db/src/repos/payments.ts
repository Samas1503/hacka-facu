import { and, eq } from "drizzle-orm";

import type { PaymentStatus } from "../enums";
import { expenses, paymentShares, payments } from "../schema";
import type { DbOrTx } from "./types";

export type Payment = typeof payments.$inferSelect;
export type NewPayment = typeof payments.$inferInsert;
export type PaymentShare = typeof paymentShares.$inferSelect;
export type NewPaymentShare = typeof paymentShares.$inferInsert;
export type Expense = typeof expenses.$inferSelect;
export type NewExpense = typeof expenses.$inferInsert;

export function paymentsRepo(db: DbOrTx) {
  return {
    async create(input: NewPayment) {
      const [row] = await db.insert(payments).values(input).returning();
      return row;
    },

    async findById(id: string) {
      const [row] = await db.select().from(payments).where(eq(payments.id, id)).limit(1);
      return row ?? null;
    },

    async findByTxSignature(txSignature: string) {
      const [row] = await db
        .select()
        .from(payments)
        .where(eq(payments.txSignature, txSignature))
        .limit(1);
      return row ?? null;
    },

    async findByConsortiumAndRefHash(consortiumId: string, referenceHash: string) {
      const [row] = await db
        .select()
        .from(payments)
        .where(
          and(eq(payments.consortiumId, consortiumId), eq(payments.referenceHash, referenceHash)),
        )
        .limit(1);
      return row ?? null;
    },

    async listByConsortium(consortiumId: string) {
      return db.select().from(payments).where(eq(payments.consortiumId, consortiumId));
    },

    async confirmPayment(id: string, txSignature: string, confirmedAt = new Date()) {
      const [row] = await db
        .update(payments)
        .set({
          status: "CONFIRMED",
          txSignature,
          confirmedAt,
          updatedAt: new Date(),
        })
        .where(eq(payments.id, id))
        .returning();
      return row ?? null;
    },

    async updateStatus(id: string, status: PaymentStatus) {
      const [row] = await db
        .update(payments)
        .set({ status, updatedAt: new Date() })
        .where(eq(payments.id, id))
        .returning();
      return row ?? null;
    },

    async insertShares(shares: NewPaymentShare[]) {
      if (shares.length === 0) return [];
      return db.insert(paymentShares).values(shares).returning();
    },

    async listSharesByPayment(paymentId: string) {
      return db.select().from(paymentShares).where(eq(paymentShares.paymentId, paymentId));
    },

    async createExpense(input: NewExpense) {
      const [row] = await db.insert(expenses).values(input).returning();
      return row;
    },

    async findExpenseByTxSignature(txSignature: string) {
      const [row] = await db
        .select()
        .from(expenses)
        .where(eq(expenses.txSignature, txSignature))
        .limit(1);
      return row ?? null;
    },

    async listExpensesByConsortium(consortiumId: string) {
      return db.select().from(expenses).where(eq(expenses.consortiumId, consortiumId));
    },
  };
}
