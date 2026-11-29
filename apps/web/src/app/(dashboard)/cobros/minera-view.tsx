"use client";

import { CircleCheck, HandCoins } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { OnchainLink } from "@/components/brand/onchain-link";
import { Panel } from "@/components/brand/panel";
import { useRole } from "@/components/layout/role-context";
import { TxSteps } from "./tx-sim";
import { apiErrorMessage } from "@/lib/api-client";
import { useApiQuery } from "@/lib/use-api-query";
import { signSendAndConfirm } from "@/lib/solana-tx";
import { formatUsdc } from "@/lib/format";
import { ListConsortiaResponse } from "@/shared/api/consortia";
import { apiFetch } from "@/lib/api-client";
import type { PrepareTxResponse } from "@/shared/api/consortia";
import {
  ListPaymentsResponse,
  PreparePaymentResponse,
} from "@/shared/api/payments";
import { CascadeStems } from "@/components/charts/cascade-stems";
import { paymentToRow } from "./cobros-data";
import { PaymentCapsules } from "@/components/charts/payment-capsules";
import { PaymentsTable } from "./payments-table";

type TxState =
  | { phase: "idle" }
  | { phase: "preparing" | "signing" | "confirming" }
  | { phase: "done"; signature: string }
  | { phase: "error"; message: string };

export function MineraView() {
  const { role, session } = useRole();
  const [consortiumId, setConsortiumId] = useState<string | null>(null);
  const [reference, setReference] = useState("");
  const [amount, setAmount] = useState("");
  const [tx, setTx] = useState<TxState>({ phase: "idle" });
  const [confirmError, setConfirmError] = useState<string | null>(null);

  // La minera demo (isDemoMinera) ve todos los consorcios vía listForActor.
  const list = useApiQuery(`cobros-consortia:${session.authVersion}`, () =>
    apiFetch("/api/consortia?limit=100", ListConsortiaResponse),
  );

  const awarded = (list.data?.items ?? []).filter((c) => c.status === "AWARDED");
  const selected =
    awarded.find((c) => c.id === consortiumId) ?? awarded[0] ?? null;

  const payments = useApiQuery(
    `cobros-payments:${selected?.id ?? "none"}:${session.authVersion}`,
    () =>
      selected
        ? apiFetch(`/api/consortia/${selected.id}/payments`, ListPaymentsResponse)
        : Promise.resolve({ items: [], total: 0, limit: 50, offset: 0 }),
  );

  if (session.status === "signing-in" || list.loading) {
    return <div className="glass h-72 animate-pulse rounded-2xl" />;
  }

  if (awarded.length === 0 || !selected) {
    return (
      <div className="glass reveal flex max-w-lg flex-col items-center gap-3 rounded-2xl p-8 text-center">
        <p className="text-sm text-muted-foreground">
          No hay consorcios adjudicados todavía. Cuando una UTE quede AWARDED,
          acá liquidás los certificados y el reparto sale por contrato a cada
          socio.
        </p>
        <Link
          href="/consorcios"
          className="rounded-lg bg-secondary px-4 py-2.5 text-sm font-medium transition-colors hover:bg-track"
        >
          Ver consorcios
        </Link>
      </div>
    );
  }

  const rows = (payments.data?.items ?? []).map(paymentToRow);
  const paid = rows.reduce((a, p) => a + p.amount, 0);
  const fees = rows.reduce((a, p) => a + p.fee, 0);
  const parsed = Number(amount.replace(/\./g, "").replace(",", ".")) || 0;

  const cobrar = async () => {
    if (!parsed || tx.phase === "preparing" || tx.phase === "signing" || tx.phase === "confirming") return;
    setConfirmError(null);
    setTx({ phase: "preparing" });
    let prepared: PrepareTxResponse;
    try {
      prepared = await apiFetch(
        `/api/consortia/${selected.id}/payments/prepare`,
        PreparePaymentResponse,
        {
          method: "POST",
          body: {
            reference:
              reference.trim() || `CERT-${String(rows.length + 1).padStart(3, "0")}`,
            // La API espera unidades mínimas de USDC (6 decimales) en string.
            amount: BigInt(Math.round(parsed * 1_000_000)).toString(),
          },
        },
      );
    } catch (err) {
      setTx({ phase: "error", message: apiErrorMessage(err) });
      return;
    }
    try {
      setTx({ phase: "signing" });
      const confirming = window.setTimeout(
        () => setTx((t) => (t.phase === "signing" ? { phase: "confirming" } : t)),
        1500,
      );
      const { signature } = await signSendAndConfirm(prepared, role.id);
      window.clearTimeout(confirming);
      setTx({ phase: "done", signature });
      setAmount("");
      setReference("");
      payments.refetch();
    } catch (err) {
      setTx({ phase: "error", message: apiErrorMessage(err) });
    }
  };

  return (
    <div className="grid items-start gap-4 lg:grid-cols-5">
      <div className="reveal lg:col-span-3" style={{ "--i": 1 } as React.CSSProperties}>
        <Panel
          title="Liquidar certificado"
          aside={
            awarded.length > 1 ? (
              <select
                value={selected.id}
                onChange={(e) => setConsortiumId(e.target.value)}
                aria-label="Consorcio adjudicado"
                className="rounded-md border border-input bg-card px-2 py-1 text-xs"
              >
                {awarded.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            ) : (
              selected.name
            )
          }
        >
          <form
            className="flex flex-col gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              void cobrar();
            }}
          >
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-muted-foreground">
                  Referencia
                </span>
                <input
                  value={reference}
                  onChange={(e) => setReference(e.target.value)}
                  placeholder={`CERT-${String(rows.length + 1).padStart(3, "0")}`}
                  className="rounded-lg border border-input bg-background/60 px-3 py-2.5 text-sm outline-none placeholder:text-muted-foreground/60"
                />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-muted-foreground">
                  Monto del certificado (USDC)
                </span>
                <input
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  inputMode="decimal"
                  placeholder="10000"
                  className="rounded-lg border border-input bg-background/60 px-3 py-2.5 text-sm outline-none tabular placeholder:text-muted-foreground/60"
                />
              </label>
            </div>

            {tx.phase !== "preparing" && tx.phase !== "signing" && tx.phase !== "confirming" && tx.phase !== "done" && (
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="submit"
                  disabled={!parsed}
                  className="inline-flex items-center gap-2 rounded-lg bg-action px-4 py-2.5 text-sm font-medium text-primary-foreground transition-[filter] hover:brightness-110 active:brightness-95 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <HandCoins className="size-4" aria-hidden />
                  Cobrar certificado
                </button>
                <p className="text-xs text-muted-foreground">
                  Una sola transacción reparte a los socios según su %, retiene
                  la comisión de plataforma y el fondo de reserva.
                </p>
              </div>
            )}

            {(tx.phase === "preparing" || tx.phase === "signing" || tx.phase === "confirming") && (
              <TxSteps phase={tx.phase} signature={null} />
            )}
            {tx.phase === "done" && (
              <div className="flex items-center gap-2 text-sm text-ok">
                <CircleCheck className="size-4" aria-hidden />
                Reparto confirmado
                <OnchainLink kind="tx" value={tx.signature}>
                  ver tx
                </OnchainLink>
              </div>
            )}
            {tx.phase === "error" && (
              <p role="alert" className="rounded-lg bg-bad/10 px-3 py-2 text-xs text-bad">
                {tx.message}
              </p>
            )}
            {confirmError && (
              <p role="alert" className="text-xs text-bad">{confirmError}</p>
            )}
          </form>

          {rows.length > 0 && (
            <div className="mt-5 border-t border-border pt-4">
              <h3 className="mb-3 text-xs font-medium tracking-[0.08em] text-muted-foreground uppercase">
                Último reparto real
              </h3>
              <CascadeStems
                amount={rows.at(-1)!.amount}
                fee={rows.at(-1)!.fee}
                reserve={rows.at(-1)!.reserve}
                shares={rows.at(-1)!.shares.map((s) => ({
                  name: s.legalName,
                  amount: s.amount,
                }))}
              />
            </div>
          )}
        </Panel>
      </div>

      <div className="reveal lg:col-span-2" style={{ "--i": 2 } as React.CSSProperties}>
        <Panel title="Lo pagado" aside="certificados confirmados">
          <div className="flex flex-col gap-4">
            <PaymentCapsules
              payments={rows.map((p) => ({ label: p.label, amount: p.amount }))}
            />
            <dl className="grid grid-cols-2 gap-3">
              <div className="rounded-xl bg-background/60 p-3.5">
                <dt className="text-[10px] font-medium tracking-[0.08em] text-muted-foreground uppercase">
                  Cobrado en total
                </dt>
                <dd className="mt-1 text-lg font-light tabular">
                  <>{formatUsdc(paid)}</>
                </dd>
              </div>
              <div className="rounded-xl bg-background/60 p-3.5">
                <dt className="text-[10px] font-medium tracking-[0.08em] text-muted-foreground uppercase">
                  Comisiones de plataforma
                </dt>
                <dd className="mt-1 text-lg font-light tabular">
                  <>{formatUsdc(fees)}</>
                </dd>
              </div>
            </dl>
          </div>
        </Panel>
      </div>

      <div className="reveal lg:col-span-5" style={{ "--i": 3 } as React.CSSProperties}>
        <Panel
          title="Detalle por certificado"
          aside="cada fila es una tx en Solana"
        >
          <PaymentsTable payments={rows} meWallet={session.wallet} />
        </Panel>
      </div>
    </div>
  );
}
