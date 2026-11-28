import { formatUsdc } from "@/lib/format";

/** Progreso del Fondo Común (todo-o-nada). Tarjeta azul con anillo, como el "goals completion" de la referencia. */
export function FundDonut({ deposited, required, signed, total }: { deposited: number; required: number; signed: number; total: number }) {
  const pct = required > 0 ? Math.min(deposited / required, 1) : 0;
  const r = 34;
  const c = 2 * Math.PI * r;
  return (
    <section className="flex flex-col overflow-hidden rounded-2xl bg-action text-primary-foreground">
      <div className="flex items-center justify-between gap-4 p-5">
        <div className="flex flex-col gap-1">
          <h3 className="text-xs opacity-80">Fondo Común en escrow</h3>
          <span className="tabular text-3xl font-semibold tracking-tight">{Math.round(pct * 100)}%</span>
          <span className="tabular text-xs opacity-80">
            {formatUsdc(deposited)} / {formatUsdc(required)}
          </span>
        </div>
        <svg viewBox="0 0 80 80" className="size-20 -rotate-90" role="img" aria-label={`Fondo Común ${Math.round(pct * 100)}% depositado`}>
          <circle cx="40" cy="40" r={r} fill="none" stroke="currentColor" strokeOpacity={0.25} strokeWidth={7} />
          <circle
            cx="40"
            cy="40"
            r={r}
            fill="none"
            stroke="currentColor"
            strokeWidth={7}
            strokeLinecap="round"
            strokeDasharray={c}
            strokeDashoffset={c * (1 - pct)}
            className="transition-[stroke-dashoffset] duration-700"
          />
        </svg>
      </div>
      <p className="bg-black/20 px-5 py-2.5 text-center text-xs">
        {signed} de {total} socios firmaron · si falta uno al vencer, todos recuperan el 100%
      </p>
    </section>
  );
}
