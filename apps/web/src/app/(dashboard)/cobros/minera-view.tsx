"use client";

import { ArrowDownToLine, Send } from "lucide-react";
import { useState } from "react";
import { OnchainLink } from "@/components/brand/onchain-link";
import { Panel } from "@/components/brand/panel";
import { StatusBadge } from "@/components/brand/status-badge";
import { CascadeStems } from "@/components/charts/cascade-stems";
import { bpsToPct, formatUsdc, memberColor } from "@/lib/format";
import {
  cascadeSplit,
  cobrosConsortium as c,
  demoCobros,
  type CobroPayment,
} from "@/shared/mocks/cobros";
import { PaymentsTable } from "./payments-table";
import { TxSteps, useSimulatedTx } from "./tx-sim";

const inputClass =
  "w-full rounded-lg border border-input bg-background/60 px-3 py-2 text-sm outline-none transition-colors placeholder:text-muted-foreground/60 focus:border-action/60";

/** Rol minera (demo): paga un certificado y el cobro se reparte en cascada al instante. */
export function MineraView() {
  const [payments, setPayments] = useState<CobroPayment[]>(demoCobros);
  const [certNo, setCertNo] = useState("10");
  const [amountStr, setAmountStr] = useState("52000");
  const [error, setError] = useState<string | null>(null);
  const [last, setLast] = useState<CobroPayment | null>(null);
  const tx = useSimulatedTx();

  const pay = async (e: React.FormEvent) => {
    e.preventDefault();
    const amount = Number(amountStr.replace(/\./g, "").replace(",", "."));
    const ref = certNo.trim();
    if (!ref) {
      setError("Ingresá el número del certificado de obra.");
      return;
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      setError("Ingresá un monto mayor a 0 USDC.");
      return;
    }
    if (amount > 1_000_000) {
      setError("El monto máximo de prueba es 1.000.000 USDC.");
      return;
    }
    setError(null);

    // TODO(api|chain): POST /api/consortia/:id/payments/prepare { reference: ref, amount }
    // → la wallet firma distribute_payment → POST /api/tx/confirm.
    const signature = await tx.run();
    if (!signature) return;

    const split = cascadeSplit(amount, c.feeBps, c.reserveBps);
    const payment: CobroPayment = {
      id: `cert-${Date.now()}`,
      label: `C${payments.length + 1}`,
      reference: `Certificado de obra N.º ${ref}`,
      amount,
      fee: split.fee,
      reserve: split.reserve,
      shares: split.shares,
      txSignature: signature,
      confirmedAt: new Date().toISOString(),
    };
    setPayments((p) => [...p, payment]);
    setLast(payment);
  };

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-4">
      <div className="grid gap-4 lg:grid-cols-5">
        <div className="reveal lg:col-span-2">
          <Panel
            title="Pagar certificado de obra"
            aside={<StatusBadge status={c.status} />}
            className="h-full"
          >
            <form onSubmit={pay} className="flex flex-col gap-4">
              <label className="flex flex-col gap-1.5 text-sm">
                <span className="text-xs font-medium tracking-[0.08em] text-muted-foreground uppercase">
                  Consorcio adjudicado
                </span>
                <select className={inputClass} defaultValue={c.id}>
                  <option value={c.id}>{c.name}</option>
                </select>
                <span className="text-xs text-muted-foreground">{c.tender}</span>
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="flex flex-col gap-1.5 text-sm">
                  <span className="text-xs font-medium tracking-[0.08em] text-muted-foreground uppercase">
                    N.º de certificado
                  </span>
                  <input
                    className={inputClass}
                    value={certNo}
                    onChange={(e) => setCertNo(e.target.value)}
                    placeholder="10"
                    inputMode="numeric"
                  />
                </label>
                <label className="flex flex-col gap-1.5 text-sm">
                  <span className="text-xs font-medium tracking-[0.08em] text-muted-foreground uppercase">
                    Monto · USDC prueba
                  </span>
                  <input
                    className={inputClass}
                    value={amountStr}
                    onChange={(e) => setAmountStr(e.target.value)}
                    placeholder="50000"
                    inputMode="decimal"
                  />
                </label>
              </div>
              {error && (
                <p role="alert" className="text-xs text-bad">
                  {error}
                </p>
              )}
              <p className="rounded-lg bg-gold/10 px-3 py-2 text-xs text-gold">
                Liquidación simulada — en producción: transferencia bancaria +
                rampa regulada.
              </p>
              <button
                type="submit"
                disabled={tx.busy}
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-action px-4 py-2.5 text-sm font-medium text-primary-foreground transition-[filter] hover:brightness-110 active:brightness-95 disabled:opacity-50"
              >
                <Send className="size-4" aria-hidden />
                {tx.busy ? "Liquidando…" : "Pagar certificado"}
              </button>
              <TxSteps phase={tx.phase} signature={tx.signature} />
            </form>
          </Panel>
        </div>

        <div
          className="reveal lg:col-span-3"
          style={{ "--i": 1 } as React.CSSProperties}
        >
          <Panel
            title="Reparto en cascada"
            aside={
              last ? (
                <OnchainLink kind="tx" value={last.txSignature} />
              ) : (
                <span className="text-xs">fee → reserva → socios</span>
              )
            }
            className="h-full"
          >
            {last ? (
              <div key={last.id}>
                <CascadeStems
                  amount={last.amount}
                  fee={last.fee}
                  reserve={last.reserve}
                  shares={c.members.map((m, i) => ({
                    name: m.name,
                    amount: last.shares[i],
                  }))}
                />
                <ul className="mt-2 grid gap-1.5 text-xs sm:grid-cols-3">
                  {c.members.map((m, i) => (
                    <li key={m.roleId} className="flex items-center gap-2">
                      <span
                        className="size-1.5 rounded-full"
                        style={{ background: memberColor(i) }}
                        aria-hidden
                      />
                      <span className="truncate text-muted-foreground">
                        {m.name} · {bpsToPct(m.bps)}
                      </span>
                      <span className="ml-auto whitespace-nowrap">
                        {formatUsdc(last.shares[i], true)}
                      </span>
                    </li>
                  ))}
                </ul>
                <p className="mt-3 text-xs text-muted-foreground">
                  {last.reference}: comisión {formatUsdc(last.fee, true)} (0,5%),
                  reserva {formatUsdc(last.reserve, true)} (10% del neto) y el
                  resto a los socios — el último recibe el remanente exacto.
                </p>
              </div>
            ) : (
              <div className="flex h-full min-h-56 flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-border p-6 text-center">
                <ArrowDownToLine
                  className="size-6 text-muted-foreground"
                  aria-hidden
                />
                <p className="max-w-72 text-sm text-muted-foreground">
                  Apenas se liquida el pago, el reparto se calcula y se dibuja
                  acá: primero la comisión, después la reserva y al final cada
                  socio.
                </p>
              </div>
            )}
          </Panel>
        </div>
      </div>

      <div className="reveal" style={{ "--i": 2 } as React.CSSProperties}>
        <Panel
          title="Certificados pagados"
          aside={`${payments.length} en total`}
        >
          <PaymentsTable payments={payments} members={c.members} />
        </Panel>
      </div>
    </div>
  );
}
