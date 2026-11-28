import { CircleAlert, CircleCheck } from "lucide-react";
import { bpsToPct } from "@/lib/format";
import { cn } from "@/lib/utils";

/** Cupo local de la UTE contra el mínimo del Dec. 290/24. Verde/rojo siempre con ícono + texto. */
export function LocalShareMeter({
  localBps,
  requiredBps = 3000,
}: {
  localBps: number;
  requiredBps?: number;
}) {
  const ok = localBps >= requiredBps;
  const pct = Math.min(localBps / 100, 100);
  const req = requiredBps / 100;
  return (
    <div className="flex flex-col gap-3">
      <p className="flex items-baseline gap-2">
        <span className="text-4xl font-medium tracking-tight">
          {bpsToPct(localBps)}
        </span>
        <span className="text-sm text-muted-foreground">
          de participación local
        </span>
      </p>
      <div className="pt-6">
        <div
          className="relative h-2.5 rounded-full bg-track"
          role="meter"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={pct}
          aria-label={`Cupo local ${bpsToPct(localBps)}, mínimo ${bpsToPct(requiredBps)}`}
        >
          <div
            className={cn(
              "h-full rounded-full transition-[width] duration-500 ease-out",
              ok ? "bg-ok" : "bg-bad",
            )}
            style={{ width: `${pct}%` }}
          />
          <div
            className="absolute -top-1.5 h-5.5 w-0.5 rounded-full bg-foreground"
            style={{ left: `${req}%` }}
            aria-hidden
          />
          <span
            className="absolute -top-6 -translate-x-1/2 whitespace-nowrap text-xs text-muted-foreground"
            style={{ left: `${req}%` }}
          >
            mínimo {bpsToPct(requiredBps)}
          </span>
        </div>
      </div>
      <p
        className={cn(
          "flex items-start gap-1.5 text-sm",
          ok ? "text-ok" : "text-bad",
        )}
      >
        {ok ? (
          <CircleCheck className="mt-0.5 size-4 shrink-0" aria-hidden />
        ) : (
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
        )}
        {ok
          ? "Cumple el cupo del Decreto 290/24"
          : `Faltan ${bpsToPct(requiredBps - localBps)} de proveedores locales`}
      </p>
    </div>
  );
}
