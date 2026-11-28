import { CircleAlert, CircleCheck } from "lucide-react";
import { bpsToPct } from "@/lib/format";
import { cn } from "@/lib/utils";

/** Cupo local de la UTE contra el mínimo del Dec. 290/24. Verde/rojo siempre acompañado de ícono + texto. */
export function LocalShareMeter({ localBps, requiredBps = 3000 }: { localBps: number; requiredBps?: number }) {
  const ok = localBps >= requiredBps;
  const pct = Math.min(localBps / 100, 100);
  const req = requiredBps / 100;
  return (
    <div className="flex flex-col gap-2">
      <div
        className="relative mt-5 h-2.5 rounded-full bg-track"
        role="meter"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
        aria-label={`Cupo local ${bpsToPct(localBps)}, mínimo ${bpsToPct(requiredBps)}`}
      >
        <div
          className={cn("h-full rounded-full transition-[width] duration-700 ease-out", ok ? "bg-ok" : "bg-bad")}
          style={{ width: `${pct}%` }}
        />
        <div className="absolute -top-1.5 h-5.5 w-0.5 rounded-full bg-foreground" style={{ left: `${req}%` }} aria-hidden />
        <span className="absolute -top-6 -translate-x-1/2 text-[11px] text-muted-foreground" style={{ left: `${req}%` }}>
          mín. {bpsToPct(requiredBps)}
        </span>
      </div>
      <p className={cn("flex items-center gap-1.5 text-xs", ok ? "text-ok" : "text-bad")}>
        {ok ? <CircleCheck className="size-3.5" aria-hidden /> : <CircleAlert className="size-3.5" aria-hidden />}
        {ok
          ? "Cumple el cupo local (Dec. 290/24)"
          : `Faltan ${bpsToPct(requiredBps - localBps)} de proveedores locales`}
      </p>
    </div>
  );
}
