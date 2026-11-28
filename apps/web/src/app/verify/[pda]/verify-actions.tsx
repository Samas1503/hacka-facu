"use client";

import { Printer, ShieldCheck } from "lucide-react";
import { useSyncExternalStore } from "react";

function subscribeTick(cb: () => void) {
  const t = setInterval(cb, 15_000);
  return () => clearInterval(t);
}

/** "Verificado contra Solana ✓ hace N min" — la fecha la fija el servidor por request. */
export function ReconciledAgo({ at }: { at: string }) {
  const now = useSyncExternalStore(
    subscribeTick,
    () => Math.floor(Date.now() / 15_000) * 15_000,
    () => null,
  );
  const mins = now === null ? null : Math.max(0, Math.round((now - new Date(at).getTime()) / 60_000));
  const text =
    mins === null
      ? "recién verificado"
      : mins < 1
        ? "hace segundos"
        : mins < 60
          ? `hace ${mins} min`
          : `hace ${Math.floor(mins / 60)} h ${mins % 60} min`;
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-ok/15 px-3 py-1 text-xs font-medium text-ok">
      <ShieldCheck className="size-3.5" aria-hidden />
      Verificado contra Solana · {text}
    </span>
  );
}

export function PrintButton() {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm text-muted-foreground transition-colors hover:bg-card hover:text-foreground print:hidden"
    >
      <Printer className="size-4" aria-hidden />
      Imprimir
    </button>
  );
}
