import { microToUsdc } from "@/lib/api-adapters";
import type { PaymentView } from "@consorcios/shared/api/payments";

/** PaymentView de la API → filas visuales de la tabla/cápsulas. */
export type CobroRow = {
  id: string;
  label: string;
  reference: string;
  amount: number;
  fee: number;
  reserve: number;
  status: PaymentView["status"];
  /** Alineado con `shares` de la API (position del consorcio). */
  shares: { companyId: string; legalName: string; shareBps: number; amount: number; wallet: string }[];
  txSignature: string | null;
  confirmedAt: string | null;
};

export function paymentToRow(p: PaymentView, index: number): CobroRow {
  return {
    id: p.id,
    label: `C${index + 1}`,
    reference: p.reference,
    amount: microToUsdc(p.amount),
    fee: microToUsdc(p.feeAmount),
    reserve: microToUsdc(p.reserveAmount),
    status: p.status,
    shares: p.shares.map((s) => ({
      companyId: s.companyId,
      legalName: s.legalName,
      shareBps: s.shareBps,
      amount: microToUsdc(s.amount),
      wallet: s.wallet,
    })),
    txSignature: p.txSignature,
    confirmedAt: p.confirmedAt,
  };
}

/** Corta el nombre de la empresa para las columnas de la tabla. */
export const shortName = (legalName: string) =>
  legalName.split(" ")[0].replace(/[.,]/g, "");
