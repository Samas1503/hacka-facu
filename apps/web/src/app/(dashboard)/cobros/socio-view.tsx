"use client";

import { Landmark, Send } from "lucide-react";
import { useState } from "react";
import { OnchainLink } from "@/components/brand/onchain-link";
import { Panel } from "@/components/brand/panel";
import { StatusBadge } from "@/components/brand/status-badge";
import { PaymentCapsules } from "@/components/charts/payment-capsules";
import { CountUp } from "@/components/motion/count-up";
import { useRole } from "@/components/layout/role-context";
import { formatUsdc, shortHash } from "@/lib/format";
import { cn } from "@/lib/utils";
import {
  cobrosConsortium as c,
  demoCobros,
  demoExpenses,
  reserveBalance,
  type ReserveExpense,
} from "@/shared/mocks/cobros";
import { PaymentsTable } from "./payments-table";
import { TxSteps, useSimulatedTx } from "./tx-sim";

const dateFmt = new Intl.DateTimeFormat("es-AR", {
  day: "2-digit",
  month: "short",
});

/** Rol socio: historial de cobros con el reparto y la reserva para gastos comunes. */
export function SocioView() {
  const { role } = useRole();
  const [tab, setTab] = useState<"cobros" | "reserva">("cobros");
  const [expenses, setExpenses] = useState<ReserveExpense[]>(demoExpenses);
  const me = c.members.find((m) => m.roleId === role.id);
  const isRepresentative = me?.roleId === c.members[0].roleId;
  const totalCollected = demoCobros.reduce((a, p) => a + p.amount, 0);
  const balance = reserveBalance(demoCobros, expenses);
  const myTotal = me
    ? demoCobros.reduce((a, p) => a + p.shares[
        c.members.findIndex((m) => m.roleId === me.roleId)
      ], 0)
    : 0;

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-4">
      <section className="glass reveal flex flex-col gap-4 rounded-2xl p-5 md:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex flex-col gap-1.5">
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-2xl font-medium tracking-tight text-balance">
                Cobros
              </h1>
              <StatusBadge status={c.status} />
            </div>
            <p className="text-sm text-muted-foreground">
              {c.name} · {c.tender}
            </p>
          </div>
          <div
            role="tablist"
            aria-label="Secciones de cobros"
            className="flex rounded-full border border-border bg-background/60 p-1"
          >
            {(
              [
                ["cobros", "Cobros"],
                ["reserva", "Reserva"],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                role="tab"
                aria-selected={tab === id}
                onClick={() => setTab(id)}
                className={cn(
                  "rounded-full px-4 py-1.5 text-sm transition-colors",
                  tab === id
                    ? "bg-card font-medium text-foreground"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        <dl className="grid grid-cols-2 gap-4 sm:grid-cols-3">
          <div className="flex flex-col gap-1">
            <dt className="text-[10px] font-medium tracking-[0.08em] text-muted-foreground uppercase">
              Cobrado · USDC
            </dt>
            <dd className="text-2xl font-light tracking-tight">
              <CountUp value={totalCollected / 1000} suffix="k" />
            </dd>
          </div>
          <div className="flex flex-col gap-1">
            <dt className="text-[10px] font-medium tracking-[0.08em] text-muted-foreground uppercase">
              {me ? `Tu parte · ${me.name.split(" ")[0]}` : "Repartido"} · USDC
            </dt>
            <dd className="text-2xl font-light tracking-tight">
              <CountUp value={myTotal / 1000} decimals={1} suffix="k" />
            </dd>
          </div>
          <div className="flex flex-col gap-1">
            <dt className="text-[10px] font-medium tracking-[0.08em] text-muted-foreground uppercase">
              Reserva actual · USDC
            </dt>
            <dd className="text-2xl font-light tracking-tight text-gold">
              <CountUp value={balance} />
            </dd>
          </div>
        </dl>
      </section>

      {tab === "cobros" ? (
        <>
          <div
            className="reveal"
            style={{ "--i": 1 } as React.CSSProperties}
          >
            <Panel
              title="Historial de cobros"
              aside="por certificado de obra"
            >
              <PaymentCapsules
                payments={demoCobros.map((p) => ({
                  label: p.label,
                  amount: p.amount,
                }))}
              />
            </Panel>
          </div>
          <div
            className="reveal"
            style={{ "--i": 2 } as React.CSSProperties}
          >
            <Panel
              title="Detalle por certificado"
              aside="el reparto ya descontó comisión y reserva"
            >
              <PaymentsTable
                payments={demoCobros}
                members={c.members}
                meRoleId={me?.roleId}
              />
            </Panel>
          </div>
        </>
      ) : (
        <ReservaPanel
          balance={balance}
          expenses={expenses}
          setExpenses={setExpenses}
          isRepresentative={isRepresentative}
        />
      )}
    </div>
  );
}

function ReservaPanel({
  balance,
  expenses,
  setExpenses,
  isRepresentative,
}: {
  balance: number;
  expenses: ReserveExpense[];
  setExpenses: React.Dispatch<React.SetStateAction<ReserveExpense[]>>;
  isRepresentative: boolean;
}) {
  const [payee, setPayee] = useState<string>(c.expensePayees[0].wallet);
  const [amountStr, setAmountStr] = useState("1200");
  const [ref, setRef] = useState("");
  const [error, setError] = useState<string | null>(null);
  const tx = useSimulatedTx();

  const payExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    const amount = Number(amountStr.replace(/\./g, "").replace(",", "."));
    if (!Number.isFinite(amount) || amount <= 0) {
      setError("Ingresá un monto mayor a 0 USDC.");
      return;
    }
    if (amount > balance) {
      setError(`El gasto supera el saldo de la reserva (${formatUsdc(balance)}).`);
      return;
    }
    if (!ref.trim()) {
      setError("Ingresá una referencia para auditar el gasto.");
      return;
    }
    setError(null);

    // TODO(api|chain): POST /api/consortia/:id/tx/expense { payeeWallet, amount, reference }
    // → el representante firma pay_expense → POST /api/tx/confirm (solo si payee ∈ expense_payees).
    const signature = await tx.run();
    if (!signature) return;
    const p = c.expensePayees.find((x) => x.wallet === payee)!;
    setExpenses((xs) => [
      ...xs,
      {
        id: `exp-${Date.now()}`,
        payee: p.wallet,
        payeeLabel: p.label,
        amount,
        reference: ref.trim(),
        txSignature: signature,
        paidAt: new Date().toISOString(),
      },
    ]);
    setRef("");
  };

  return (
    <div className="grid gap-4 lg:grid-cols-5">
      <div
        className="reveal flex flex-col gap-4 lg:col-span-2"
        style={{ "--i": 1 } as React.CSSProperties}
      >
        <Panel title="Saldo de la reserva" aside="vault separado del Fondo Común">
          <div className="flex items-end gap-3">
            <p className="text-4xl font-light tracking-tight text-gold">
              <CountUp value={balance} />
            </p>
            <p className="pb-1 text-sm text-muted-foreground">USDC</p>
          </div>
          <p className="mt-3 flex items-center gap-2 text-xs text-muted-foreground">
            <Landmark className="size-3.5 shrink-0" aria-hidden />
            <OnchainLink value={c.reserveVault}>
              Reserve vault en Solscan
            </OnchainLink>
          </p>
          <p className="mt-3 text-xs text-muted-foreground">
            Se alimenta del 10% del neto de cada cobro y solo puede pagar a los
            destinatarios fijados al crear el consorcio. Lo que sobre se reparte
            entre los socios al cerrar.
          </p>
        </Panel>

        {isRepresentative && (
          <Panel title="Pagar gasto común" aside="solo el representante">
            <form onSubmit={payExpense} className="flex flex-col gap-3.5">
              <label className="flex flex-col gap-1.5 text-sm">
                <span className="text-xs font-medium tracking-[0.08em] text-muted-foreground uppercase">
                  Destinatario permitido
                </span>
                <select
                  className="w-full rounded-lg border border-input bg-background/60 px-3 py-2 text-sm outline-none focus:border-action/60"
                  value={payee}
                  onChange={(e) => setPayee(e.target.value)}
                >
                  {c.expensePayees.map((p) => (
                    <option key={p.wallet} value={p.wallet}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="flex flex-col gap-1.5 text-sm">
                  <span className="text-xs font-medium tracking-[0.08em] text-muted-foreground uppercase">
                    Monto · USDC
                  </span>
                  <input
                    className="w-full rounded-lg border border-input bg-background/60 px-3 py-2 text-sm outline-none focus:border-action/60"
                    value={amountStr}
                    onChange={(e) => setAmountStr(e.target.value)}
                    inputMode="decimal"
                  />
                </label>
                <label className="flex flex-col gap-1.5 text-sm">
                  <span className="text-xs font-medium tracking-[0.08em] text-muted-foreground uppercase">
                    Referencia
                  </span>
                  <input
                    className="w-full rounded-lg border border-input bg-background/60 px-3 py-2 text-sm outline-none focus:border-action/60"
                    value={ref}
                    onChange={(e) => setRef(e.target.value)}
                    placeholder="EXP-2026-052"
                  />
                </label>
              </div>
              {error && (
                <p role="alert" className="text-xs text-bad">
                  {error}
                </p>
              )}
              <button
                type="submit"
                disabled={tx.busy}
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-action px-4 py-2.5 text-sm font-medium text-primary-foreground transition-[filter] hover:brightness-110 active:brightness-95 disabled:opacity-50"
              >
                <Send className="size-4" aria-hidden />
                {tx.busy ? "Pagando…" : "Pagar gasto común"}
              </button>
              <TxSteps phase={tx.phase} signature={tx.signature} />
            </form>
          </Panel>
        )}
      </div>

      <div
        className="reveal lg:col-span-3"
        style={{ "--i": 2 } as React.CSSProperties}
      >
        <Panel title="Gastos pagados" aside={`${expenses.length} en total`}>
          <div className="-mx-1 overflow-x-auto px-1">
            <table className="w-full min-w-xl text-sm">
              <thead>
                <tr className="text-left text-[10px] font-medium tracking-[0.08em] text-muted-foreground uppercase">
                  <th className="pb-3 pr-4 font-medium">Destinatario</th>
                  <th className="hidden pb-3 pr-4 font-medium sm:table-cell">
                    Referencia
                  </th>
                  <th className="pb-3 pr-4 text-right font-medium">Monto</th>
                  <th className="pb-3 text-right font-medium">Tx</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {[...expenses].reverse().map((x) => (
                  <tr key={x.id} className="align-baseline">
                    <td className="py-3 pr-4">
                      <div className="flex flex-col">
                        <span>{x.payeeLabel}</span>
                        <span className="font-mono text-xs text-muted-foreground">
                          {shortHash(x.payee)} ·{" "}
                          {dateFmt.format(new Date(x.paidAt))}
                        </span>
                      </div>
                    </td>
                    <td className="hidden py-3 pr-4 text-muted-foreground sm:table-cell">
                      {x.reference}
                    </td>
                    <td className="py-3 pr-4 text-right whitespace-nowrap">
                      {formatUsdc(x.amount)}
                    </td>
                    <td className="py-3 text-right">
                      <OnchainLink kind="tx" value={x.txSignature} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      </div>
    </div>
  );
}
