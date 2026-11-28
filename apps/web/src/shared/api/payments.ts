import { z } from "zod";
import { PAYMENT_STATUS } from "@/shared/domain";
import { Address, Hash, IsoDate, UsdcAmount, Uuid } from "./common";
import { PrepareTxResponse } from "./consortia";

// POST /api/consortia/:id/payments/prepare
export const PreparePaymentRequest = z.object({
  reference: z.string().trim().min(1).max(100),
  amount: UsdcAmount.refine((v) => BigInt(v) > BigInt(0), "amount debe ser > 0"),
});
export type PreparePaymentRequest = z.infer<typeof PreparePaymentRequest>;

/** Previsualización del reparto (computeSplit, contratos.md §4). */
export const PaymentSplitPreview = z.object({
  feeBps: z.number().int(),
  reserveBps: z.number().int(),
  fee: UsdcAmount,
  reserve: UsdcAmount,
  distributable: UsdcAmount,
  shares: z.array(
    z.object({
      companyId: Uuid,
      wallet: Address,
      shareBps: z.number().int(),
      position: z.number().int(),
      amount: UsdcAmount,
    }),
  ),
});
export type PaymentSplitPreview = z.infer<typeof PaymentSplitPreview>;

export const PreparePaymentResponse = PrepareTxResponse.extend({
  paymentId: Uuid,
  referenceHash: Hash,
  amount: UsdcAmount,
  preview: PaymentSplitPreview,
});
export type PreparePaymentResponse = z.infer<typeof PreparePaymentResponse>;

// GET /api/consortia/:id/payments
export const PaymentShareView = z.object({
  companyId: Uuid,
  legalName: z.string(),
  shareBps: z.number().int(),
  amount: UsdcAmount,
  wallet: Address,
});

export const PaymentView = z.object({
  id: Uuid,
  consortiumId: Uuid,
  reference: z.string(),
  referenceHash: Hash,
  amount: UsdcAmount,
  feeAmount: UsdcAmount,
  reserveAmount: UsdcAmount,
  payerWallet: Address,
  status: z.enum(PAYMENT_STATUS),
  txSignature: z.string().nullable(),
  confirmedAt: IsoDate.nullable(),
  shares: z.array(PaymentShareView),
});
export type PaymentView = z.infer<typeof PaymentView>;

export const ListPaymentsResponse = z.object({
  items: z.array(PaymentView),
});
export type ListPaymentsResponse = z.infer<typeof ListPaymentsResponse>;
