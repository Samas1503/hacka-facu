"use client";

import {
  AlertTriangle,
  Check,
  CircleAlert,
  ShieldAlert,
  X,
} from "lucide-react";
import { RadialTicks } from "@/components/charts/radial-ticks";
import { bpsToPct } from "@/lib/format";
import { cn } from "@/lib/utils";
import type {
  DemoTender,
  RequirementCheck,
  SalaAlert,
} from "@consorcios/shared/mocks/sala";

export function CompatibilityPanel({
  localBps,
  tender,
  checks,
  alerts,
  localMemberNames,
}: {
  localBps: number;
  tender: DemoTender;
  checks: RequirementCheck[];
  alerts: SalaAlert[];
  localMemberNames: string[];
}) {
  const required = tender.requiredLocalBps;
  const localOk = localBps >= required;

  return (
    <section
      className="glass reveal flex flex-col gap-4 rounded-xs p-5"
      style={{ "--i": 1 } as React.CSSProperties}
    >
      <header className="flex items-baseline justify-between gap-3">
        <h2 className="text-[15px] font-medium">Compatibilidad</h2>
        <span className="text-[11px] text-muted-foreground">en vivo</span>
      </header>

      <div className="rounded-xs bg-background/60 px-4 pt-4 pb-3">
        <RadialTicks
          valueBps={localBps}
          thresholdBps={required}
          label="Cupo local"
          live
        />
        <p
          className={cn(
            "mt-2 flex items-start justify-center gap-1.5 text-center text-xs",
            localOk ? "text-ok" : "text-bad",
          )}
          role="status"
        >
          {localOk ? (
            <>
              <Check className="mt-0.5 size-3.5 shrink-0" aria-hidden />
              Cumple el cupo del Decreto 290/24
            </>
          ) : (
            <>
              <CircleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden />
              El cupo local es menor al {bpsToPct(required)} exigido por el
              Decreto 290/24
            </>
          )}
        </p>
      </div>

      <div className="flex flex-col gap-1">
        <p className="text-[10px] font-medium tracking-[0.08em] text-muted-foreground uppercase">
          Aporta al cupo
        </p>
        {localMemberNames.length === 0 ? (
          <p className="text-xs text-muted-foreground">
            Ningún socio local todavía.
          </p>
        ) : (
          <ul className="flex flex-wrap gap-1.5">
            {localMemberNames.map((n) => (
              <li
                key={n}
                className="rounded-md bg-ok/10 px-2 py-1 text-xs text-ok"
              >
                {n}
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="flex flex-col gap-1">
        <p className="text-[10px] font-medium tracking-[0.08em] text-muted-foreground uppercase">
          Requisitos del pliego
        </p>
        <ul className="flex flex-col">
          {checks.map((c) => (
            <li
              key={c.id}
              className="flex items-center gap-2.5 border-b border-border py-2 text-sm last:border-0"
            >
              <span
                className={cn(
                  "grid size-5 shrink-0 place-items-center rounded-full",
                  c.ok ? "bg-ok/15 text-ok" : "bg-bad/15 text-bad",
                )}
              >
                {c.ok ? (
                  <Check className="size-3" aria-hidden />
                ) : (
                  <X className="size-3" aria-hidden />
                )}
              </span>
              <span className="min-w-0 flex-1 truncate font-medium">
                {c.label}
              </span>
              <span
                className={cn(
                  "shrink-0 text-xs",
                  c.ok ? "text-muted-foreground" : "text-bad",
                )}
              >
                {c.detail}
              </span>
            </li>
          ))}
        </ul>
      </div>

      <div className="flex flex-col gap-1.5">
        <p className="text-[10px] font-medium tracking-[0.08em] text-muted-foreground uppercase">
          Alertas
        </p>
        {alerts.length === 0 ? (
          <p className="flex items-center gap-2 rounded-lg bg-ok/10 px-3 py-2 text-xs text-ok">
            <Check className="size-3.5" aria-hidden />
            Todas las attestations vigentes hasta el deadline.
          </p>
        ) : (
          <ul className="flex flex-col gap-1.5">
            {alerts.map((a) => (
              <li
                key={a.id}
                className={cn(
                  "flex items-start gap-2 rounded-lg px-3 py-2 text-xs",
                  a.severity === "bad"
                    ? "bg-bad/10 text-bad"
                    : "bg-gold/10 text-gold",
                )}
              >
                {a.severity === "bad" ? (
                  <ShieldAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                ) : (
                  <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                )}
                {a.text}
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
