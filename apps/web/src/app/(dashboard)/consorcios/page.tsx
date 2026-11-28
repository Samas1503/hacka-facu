import { ArrowUpRight, CircleCheck, Clock } from "lucide-react";
import Link from "next/link";
import { StatusBadge } from "@/components/brand/status-badge";
import { bpsToPct, formatDate, formatDateTime, formatUsdc } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { ConsortiumStatus } from "@/shared/domain";
import {
  localShareBps,
  MY_CONSORTIA,
  type ConsortiumMock,
} from "@/shared/mocks/consorcios";

export const metadata = { title: "Consorcios" };

/** Qué muestra la tarjeta según el estado: deadline, último cobro o cierre. */
function meta(c: ConsortiumMock): { text: string; tone: "gold" | "muted" | "bad" } {
  switch (c.status) {
    case "OPEN":
      return c.deadlinePassed
        ? { text: `Venció el ${formatDate(c.deadline)} · reembolso disponible`, tone: "bad" }
        : { text: `Cierra ${formatDateTime(c.deadline)}`, tone: "gold" };
    case "SEALED":
      return { text: `Sellado el ${formatDate(c.sealedAt ?? c.deadline)}`, tone: "muted" };
    case "AWARDED":
      return c.lastPaymentAmount
        ? { text: `Último cobro ${formatUsdc(c.lastPaymentAmount)} · ${formatDate(c.lastPaymentAt!)}`, tone: "muted" }
        : { text: "Adjudicado · operando", tone: "muted" };
    case "LOST":
      return { text: "No adjudicado · fondo por liberar", tone: "muted" };
    case "REFUNDED":
      return { text: `Reembolsado el ${formatDate(c.closedAt ?? c.deadline)}`, tone: "muted" };
    case "CLOSED":
      return { text: "Cerrado · fondo liberado", tone: "muted" };
    default:
      return { text: "", tone: "muted" };
  }
}

const OPEN: ConsortiumStatus[] = ["OPEN"];

export default function ConsorciosPage() {
  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-4">
      <header className="glass reveal flex flex-wrap items-end justify-between gap-4 rounded-2xl p-5 md:p-6">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-medium tracking-tight">Consorcios</h1>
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

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {MY_CONSORTIA.map((c, i) => {
          const m = meta(c);
          const local = localShareBps(c);
          const ok = local >= c.requiredLocalBps;
          const signed = c.members.filter((x) => x.state === "signed").length;
          const open = OPEN.includes(c.status);
          return (
            <Link
              key={c.id}
              href={`/consorcios/${c.id}`}
              className="glass reveal group flex flex-col gap-4 rounded-2xl p-5 transition-transform duration-300 ease-out hover:-translate-y-0.5"
              style={{ "--i": i + 1 } as React.CSSProperties}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 flex-col gap-1">
                  <h2 className="truncate text-[15px] font-medium text-foreground">
                    {c.name}
                  </h2>
                  <p className="line-clamp-2 text-sm text-muted-foreground">
                    {c.tender}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <StatusBadge status={c.status} />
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
                    aria-label={`Cupo local ${bpsToPct(local)}, mínimo ${bpsToPct(c.requiredLocalBps)}`}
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
                      style={{ left: `${c.requiredLocalBps / 100}%` }}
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
    </div>
  );
}
