"use client";

import { ArrowUpRight, CircleCheck, Clock } from "lucide-react";
import Link from "next/link";
import { StatusBadge } from "@/components/brand/status-badge";
import { useRole } from "@/components/layout/role-context";
import { apiFetch } from "@/lib/api-client";
import { useApiQuery } from "@/lib/use-api-query";
import { bpsToPct, formatDate, formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import {
  GetConsortiumResponse,
  ListConsortiaResponse,
  type ConsortiumDetail,
} from "@consorcios/shared/api/consortia";
import { ListTendersResponse } from "@consorcios/shared/api/tenders";
import type { ConsortiumStatus } from "@consorcios/shared/domain";

type Card = {
  detail: ConsortiumDetail;
  tenderTitle: string;
  requiredLocalBps: number;
};

/** Qué muestra la tarjeta según el estado: deadline o cierre. */
function meta(c: ConsortiumDetail): { text: string; tone: "gold" | "muted" | "bad" } {
  const expired = Date.now() > new Date(c.deadlineAt).getTime();
  switch (c.status) {
    case "DRAFT":
      return { text: "Borrador · todavía no se creó on-chain", tone: "muted" };
    case "OPEN":
      return expired
        ? { text: `Venció el ${formatDate(c.deadlineAt)} · reembolso disponible`, tone: "bad" }
        : { text: `Cierra ${formatDateTime(c.deadlineAt)}`, tone: "gold" };
    case "SEALED":
      return { text: "Sellado · la minera revisa y adjudica", tone: "muted" };
    case "AWARDED":
      return { text: "Adjudicado · operando", tone: "muted" };
    case "LOST":
      return { text: "No adjudicado · fondo por liberar", tone: "muted" };
    case "REFUNDED":
      return { text: "Reembolsado a los socios", tone: "muted" };
    case "CLOSED":
      return { text: "Cerrado · fondo liberado", tone: "muted" };
    default:
      return { text: "", tone: "muted" };
  }
}

export function ConsorciosClient() {
  const { session } = useRole();
  const q = useApiQuery(`consortia-list:${session.authVersion}`, async () => {
    const [list, tenders] = await Promise.all([
      apiFetch("/api/consortia?limit=100", ListConsortiaResponse),
      apiFetch("/api/tenders?limit=100", ListTendersResponse),
    ]);
    const tenderMap = new Map(tenders.items.map((t) => [t.id, t]));
    const details = await Promise.all(
      list.items.map((c) => apiFetch(`/api/consortia/${c.id}`, GetConsortiumResponse)),
    );
    return details.map((detail) => {
      const tender = tenderMap.get(detail.tenderId);
      return {
        detail,
        tenderTitle: tender?.title ?? "Pliego",
        requiredLocalBps: tender?.requiredLocalBps ?? 3000,
      } satisfies Card;
    });
  });

  if (session.status === "signing-in" || q.loading) {
    return (
      <div className="mx-auto flex max-w-6xl flex-col gap-4">
        <div className="glass h-24 animate-pulse rounded-xs" />
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {[0, 1].map((i) => (
            <div key={i} className="glass h-48 animate-pulse rounded-xs" />
          ))}
        </div>
      </div>
    );
  }

  if (q.error) {
    return (
      <div className="mx-auto flex max-w-3xl flex-col items-center gap-4 py-16 text-center">
        <p className="text-sm text-bad">{q.error.message}</p>
        <button type="button" onClick={q.refetch} className="rounded-lg bg-secondary px-4 py-2 text-sm font-medium hover:bg-track">
          Reintentar
        </button>
      </div>
    );
  }

  const cards = q.data ?? [];

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-4">
      <header className="glass reveal flex flex-wrap items-end justify-between gap-4 rounded-xs p-5 md:p-6">
        <div className="flex flex-col gap-1">
          <h1 className="text-[32px] leading-[1.05] font-medium tracking-[-0.03em]">Consorcios</h1>
          <p className="text-sm text-muted-foreground">
            Tus UTEs y su estado on-chain, en Devnet.
          </p>
        </div>
        <Link
          href="/licitaciones"
          className="inline-flex items-center gap-1.5 rounded-lg bg-secondary px-3.5 py-2 text-sm font-medium transition-colors hover:bg-track"
        >
          Armar una UTE
          <ArrowUpRight className="size-3.5" aria-hidden />
        </Link>
      </header>

      {cards.length === 0 ? (
        <div className="glass reveal flex flex-col items-center gap-3 rounded-xs p-8 text-center">
          <p className="text-sm text-muted-foreground">
            Todavía no participás de ningún consorcio. Entrá a una licitación y
            armá tu UTE desde la sala.
          </p>
          <Link
            href="/licitaciones"
            className="rounded-lg bg-action px-4 py-2.5 text-sm font-medium text-primary-foreground transition-[filter] hover:brightness-110"
          >
            Ver licitaciones
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {cards.map(({ detail: c, tenderTitle, requiredLocalBps }, i) => {
            const m = meta(c);
            const local = c.localShareBps;
            const ok = local >= requiredLocalBps;
            const signed = c.members.filter((x) => x.signedAt).length;
            const open = c.status === "OPEN" || c.status === "DRAFT";
            return (
              <Link
                key={c.id}
                href={`/consorcios/${c.id}`}
                className="glass reveal group flex flex-col gap-4 rounded-xs p-5 transition-transform duration-300 ease-out hover:-translate-y-0.5"
                style={{ "--i": i + 1 } as React.CSSProperties}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 flex-col gap-1">
                    <h2 className="truncate text-[15px] font-medium text-foreground">
                      {c.name}
                    </h2>
                    <p className="line-clamp-2 text-sm text-muted-foreground">
                      {tenderTitle}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <StatusBadge status={c.status as ConsortiumStatus} />
                    <span className="grid size-7 place-items-center rounded-full border border-border text-muted-foreground transition-colors group-hover:bg-secondary group-hover:text-foreground">
                      <ArrowUpRight
                        className="size-3.5 transition-transform duration-300 ease-out group-hover:rotate-45"
                        aria-hidden
                      />
                    </span>
                  </div>
                </div>

                <div className="mt-auto flex flex-col gap-3">
                  <p
                    className={cn(
                      "flex items-start gap-1.5 text-xs",
                      m.tone === "gold"
                        ? "text-gold"
                        : m.tone === "bad"
                          ? "text-bad"
                          : "text-muted-foreground",
                    )}
                  >
                    {open ? (
                      <Clock className="mt-px size-3.5 shrink-0" aria-hidden />
                    ) : (
                      <CircleCheck className="mt-px size-3.5 shrink-0" aria-hidden />
                    )}
                    <span>
                      {m.text}
                      {open && (
                        <span className="text-muted-foreground">
                          {" "}· {signed}/{c.members.length} firmaron
                        </span>
                      )}
                    </span>
                  </p>

                  <div className="flex items-center gap-3">
                    <div
                      className="relative h-1.5 flex-1 rounded-full bg-track"
                      role="meter"
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={local / 100}
                      aria-label={`Cupo local ${bpsToPct(local)}, mínimo ${bpsToPct(requiredLocalBps)}`}
                    >
                      <div
                        className={cn(
                          "h-full rounded-full",
                          ok ? "bg-cream" : "bg-bad",
                        )}
                        style={{ width: `${Math.min(local / 100, 100)}%` }}
                      />
                      <div
                        className="absolute -top-1 h-3.5 w-0.5 rounded-full bg-gold"
                        style={{ left: `${requiredLocalBps / 100}%` }}
                        aria-hidden
                      />
                    </div>
                    <span className="shrink-0 text-xs text-muted-foreground">
                      Cupo local{" "}
                      <span className={ok ? "text-foreground" : "text-bad"}>
                        {bpsToPct(local)}
                      </span>
                    </span>
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
