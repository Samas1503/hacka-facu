import { and, eq, sql } from "drizzle-orm";

import type { PaymentStatus } from "../enums";
import { expenses, paymentShares, payments } from "../schema";
import type { DbOrTx } from "./types";

export type Payment = typeof payments.$inferSelect;
export type NewPayment = typeof payments.$inferInsert;
export type PaymentShare = typeof paymentShares.$inferSelect;
export type NewPaymentShare = typeof paymentShares.$inferInsert;
export type Expense = typeof expenses.$inferSelect;
export type NewExpense = typeof expenses.$inferInsert;

export type ConfirmPaymentInput = {
  txSignature: string;
  amount: bigint;
  feeAmount: bigint;
  reserveAmount: bigint;
  confirmedAt?: Date;
};

export type ConfirmShareInput = Pick<NewPaymentShare, "companyId" | "memberWallet" | "amount">;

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

    /** Actualiza campos de un pago (p.ej. re-preparar un PREPARED/FAILED). */
    async update(id: string, patch: Partial<Omit<NewPayment, "id" | "consortiumId">>) {
      const [row] = await db
        .update(payments)
        .set({ ...patch, updatedAt: new Date() })
        .where(eq(payments.id, id))
        .returning();
      return row ?? null;
    },

    /**
     * Confirma el pago e inserta sus shares en UNA sola sentencia (CTE con
     * UPDATE ... RETURNING + INSERT): atómico también sobre Neon HTTP, que no
     * tiene transacciones interactivas. No hace nada si ya estaba CONFIRMED.
     * Devuelve el pago resultante (o null si no existe).
     */
    async confirmWithShares(id: string, input: ConfirmPaymentInput, shares: ConfirmShareInput[]) {
      const confirmedAt = (input.confirmedAt ?? new Date()).toISOString();
      const setClause = sql`status = 'CONFIRMED',
            tx_signature = ${input.txSignature},
            amount = ${input.amount.toString()}::bigint,
            fee_amount = ${input.feeAmount.toString()}::bigint,
            reserve_amount = ${input.reserveAmount.toString()}::bigint,
            confirmed_at = ${confirmedAt}::timestamptz,
            updated_at = now()`;
      if (shares.length === 0) {
        await db.execute(
          sql`UPDATE ${payments} SET ${setClause} WHERE id = ${id}::uuid AND status <> 'CONFIRMED'`,
        );
      } else {
        const values = sql.join(
          shares.map(
            (s) =>
              sql`(${s.companyId}::uuid, ${s.memberWallet}::varchar, ${s.amount.toString()}::bigint)`,
          ),
          sql`, `,
        );
        await db.execute(sql`
          WITH upd AS (
            UPDATE ${payments} SET ${setClause}
            WHERE id = ${id}::uuid AND status <> 'CONFIRMED'
            RETURNING id
          )
          INSERT INTO ${paymentShares} (payment_id, company_id, member_wallet, amount)
          SELECT upd.id, s.company_id, s.member_wallet, s.amount
          FROM upd CROSS JOIN (VALUES ${values}) AS s(company_id, member_wallet, amount)
        `);
      }
      const [row] = await db.select().from(payments).where(eq(payments.id, id)).limit(1);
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
