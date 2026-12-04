"use client";

import { CircleCheck, PiggyBank } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { OnchainLink } from "@/components/brand/onchain-link";
import { Panel } from "@/components/brand/panel";
import { useRole } from "@/components/layout/role-context";
import { CountUp } from "@/components/motion/count-up";
import { apiFetch } from "@/lib/api-client";
import { useApiQuery } from "@/lib/use-api-query";
import { formatUsdc } from "@/lib/format";
import { cn } from "@/lib/utils";
import {
  GetConsortiumResponse,
  ListConsortiaResponse,
} from "@consorcios/shared/api/consortia";
import { ListPaymentsResponse } from "@consorcios/shared/api/payments";
import { CascadeStems } from "@/components/charts/cascade-stems";
import { paymentToRow } from "./cobros-data";
import { PaymentsTable } from "./payments-table";

type Tab = "cobros" | "reserva";

export function SocioView() {
  const { session } = useRole();
  const [tab, setTab] = useState<Tab>("cobros");
  const [consortiumId, setConsortiumId] = useState<string | null>(null);

  const list = useApiQuery(`cobros-socio:${session.authVersion}`, async () => {
    const res = await apiFetch("/api/consortia?limit=100", ListConsortiaResponse);
    const operating = res.items.filter((c) => c.status === "AWARDED");
    const details = await Promise.all(
      operating.map((c) => apiFetch(`/api/consortia/${c.id}`, GetConsortiumResponse)),
    );
    return details;
  });

  const consortia = list.data ?? [];
  const selected =
    consortia.find((c) => c.id === consortiumId) ?? consortia[0] ?? null;

  const payments = useApiQuery(
    `cobros-socio-payments:${selected?.id ?? "none"}:${session.authVersion}`,
    () =>
      selected
        ? apiFetch(`/api/consortia/${selected.id}/payments`, ListPaymentsResponse)
        : Promise.resolve({ items: [], total: 0, limit: 50, offset: 0 }),
  );

  if (session.status === "signing-in" || list.loading) {
    return <div className="glass h-72 animate-pulse rounded-xs" />;
  }

  if (!selected) {
    return (
      <div className="glass reveal flex max-w-lg flex-col items-center gap-3 rounded-xs p-8 text-center">
        <p className="text-sm text-muted-foreground">
          Tu empresa todavía no participa de una UTE adjudicada. Cuando el
          consorcio quede adjudicado, acá ves cada cobro con tu parte exacta.
        </p>
        <Link
          href="/consorcios"
          className="rounded-lg bg-secondary px-4 py-2.5 text-sm font-medium transition-colors hover:bg-track"
        >
          Ver mis consorcios
        </Link>
      </div>
    );
  }

  const rows = (payments.data?.items ?? []).map(paymentToRow);
  const myShare = rows
    .flatMap((p) => p.shares)
    .find((s) => s.wallet === session.wallet);
  const myTotal = rows.reduce(
    (a, p) =>
      a + (p.shares.find((s) => s.wallet === session.wallet)?.amount ?? 0),
    0,
  );
  const reserveTotal = rows.reduce((a, p) => a + p.reserve, 0);
  const last = rows.at(-1);

  return (
    <div className="flex flex-col gap-4">
      {consortia.length > 1 && (
        <div className="glass reveal flex flex-wrap items-center gap-2 rounded-xs p-3">
          {consortia.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setConsortiumId(c.id)}
              className={cn(
                "rounded-lg px-3 py-1.5 text-sm font-medium transition-colors",
                c.id === selected.id
                  ? "bg-secondary text-foreground"
                  : "text-muted-foreground hover:bg-secondary/60",
              )}
            >
              {c.name}
            </button>
          ))}
        </div>
      )}

      <div className="grid items-start gap-4 lg:grid-cols-5">
        <div className="reveal lg:col-span-3" style={{ "--i": 1 } as React.CSSProperties}>
          <Panel
            title={tab === "cobros" ? "Cobros" : "Reserva"}
            aside={
              <div className="flex gap-1" role="tablist" aria-label="Vista de cobros">
                {(["cobros", "reserva"] as Tab[]).map((t) => (
                  <button
                    key={t}
                    type="button"
                    role="tab"
                    aria-selected={tab === t}
                    onClick={() => setTab(t)}
                    className={cn(
                      "rounded-lg px-3 py-1.5 text-sm font-medium transition-colors",
                      tab === t
                        ? "bg-secondary text-foreground"
                        : "text-muted-foreground hover:bg-secondary/60",
                    )}
                  >
                    {t === "cobros" ? "Cobros" : "Reserva"}
                  </button>
                ))}
              </div>
            }
          >
            {tab === "cobros" ? (
              <div className="flex flex-col gap-4">
                {last ? (
                  <>
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <div>
                        <p className="text-xs text-muted-foreground">
                          Último certificado · {last.reference}
                        </p>
                        <p className="mt-1 text-3xl font-light tracking-tight tabular">
                          {formatUsdc(last.amount)}
                        </p>
                      </div>
                      {myShare && (
                        <p className="text-right">
                          <span className="block text-xs text-muted-foreground">
                            Tu parte
                          </span>
                          <span className="text-lg font-medium tabular text-gold">
                            {formatUsdc(last.shares.find((s) => s.wallet === session.wallet)?.amount ?? 0)}
                          </span>
                        </p>
                      )}
                    </div>
                    <CascadeStems
                      amount={last.amount}
                      fee={last.fee}
                      reserve={last.reserve}
                      shares={last.shares.map((s) => ({
                        name: s.legalName,
                        amount: s.amount,
                      }))}
                    />
                    {last.txSignature && (
                      <p className="flex items-center gap-2 text-xs text-muted-foreground">
                        <CircleCheck className="size-3.5 text-ok" aria-hidden />
                        Confirmado en Solana
                        <OnchainLink kind="tx" value={last.txSignature}>
                          ver reparto
                        </OnchainLink>
                      </p>
                    )}
                  </>
                ) : (
                  <p className="text-sm text-muted-foreground">
                    Todavía no hubo cobros. Cuando la minera liquide un
                    certificado, el reparto aparece acá desglosado.
                  </p>
                )}
              </div>
            ) : (
              <div className="flex flex-col gap-4">
                <div className="flex items-center gap-3">
                  <span className="grid size-10 place-items-center rounded-full bg-gold/12 text-gold">
                    <PiggyBank className="size-5" aria-hidden />
                  </span>
                  <div>
                    <p className="text-xs text-muted-foreground">
                      Fondo de reserva acumulado
                    </p>
                    <p className="text-2xl font-light tracking-tight tabular">
                      <>{formatUsdc(reserveTotal)}</>
                    </p>
                  </div>
                </div>
                <p className="text-xs text-muted-foreground">
                  Cada reparto retiene el {selected.reserveBps / 100}% en el
                  vault de reserva del consorcio
                  {selected.reserveVault && (
                    <>
                      {" "}
                      (<OnchainLink value={selected.reserveVault}>ver vault</OnchainLink>)
                    </>
                  )}
                  . Los gastos compartidos se pagan desde ahí con aprobación de
                  los socios.
                </p>
                {rows.length > 0 && (
                  <ul className="divide-y divide-border">
                    {rows.map((p) => (
                      <li
                        key={p.id}
                        className="flex items-baseline justify-between gap-3 py-2 text-sm"
                      >
                        <span className="text-muted-foreground">
                          Aporte de {p.reference}
                        </span>
                        <span className="tabular">{formatUsdc(p.reserve, true)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </Panel>
        </div>

        <div className="reveal lg:col-span-2" style={{ "--i": 2 } as React.CSSProperties}>
          <Panel title="Tus números" aside="solo lo tuyo">
            <dl className="flex flex-col gap-3">
              <div className="rounded-xs bg-background/60 p-3.5">
                <dt className="text-[10px] font-medium tracking-[0.08em] text-muted-foreground uppercase">
                  Cobrado hasta hoy
                </dt>
                <dd className="mt-1 text-2xl font-light tabular">
                  <>{formatUsdc(myTotal)}</>
                </dd>
              </div>
              <div className="rounded-xs bg-background/60 p-3.5">
                <dt className="text-[10px] font-medium tracking-[0.08em] text-muted-foreground uppercase">
                  Certificados cobrados
                </dt>
                <dd className="mt-1 text-2xl font-light tabular">
                  <CountUp value={rows.length} />
                </dd>
              </div>
              {myShare && (
                <div className="rounded-xs bg-background/60 p-3.5">
                  <dt className="text-[10px] font-medium tracking-[0.08em] text-muted-foreground uppercase">
                    Tu participación
                  </dt>
                  <dd className="mt-1 text-2xl font-light tabular">
                    {myShare.shareBps / 100}%
                  </dd>
                </div>
              )}
            </dl>
          </Panel>
        </div>

        <div className="reveal lg:col-span-5" style={{ "--i": 3 } as React.CSSProperties}>
          <Panel
            title="Detalle por certificado"
            aside="tu columna resaltada"
          >
            <PaymentsTable payments={rows} meWallet={session.wallet} />
          </Panel>
        </div>
      </div>
    </div>
  );
}
