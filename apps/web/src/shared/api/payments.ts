import { z } from "zod";
import { PAYMENT_STATUS } from "@/shared/domain";
import { Address, Hash, IsoDate, UsdcAmount, Uuid } from "./common";
import { PrepareTxResponse } from "./consortia";

// POST /api/consortia/:id/payments/prepare
export const PreparePaymentRequest = z.object({
  reference: z.string().min(1).max(100),
  amount: UsdcAmount,
});
export type PreparePaymentRequest = z.infer<typeof PreparePaymentRequest>;

export const PreparePaymentResponse = PrepareTxResponse.extend({
  paymentId: Uuid,
  referenceHash: Hash,
  amount: UsdcAmount,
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
