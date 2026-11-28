import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import { ValuePill } from "@/components/brand/viz-card";

export type FundMember = { short: string; name: string; fund: number; signed: boolean };

/** Una cápsula por socio: llena (crema) si firmó y depositó; vacía con la pastilla de lo que falta si no. */
export function FundCapsules({ members }: { members: FundMember[] }) {
  const max = Math.max(...members.map((m) => m.fund));
  return (
    <div className="flex items-end justify-center gap-5" role="list">
      {members.map((m) => {
        const h = 40 + (m.fund / max) * 60; // % de alto relativo al aporte
        return (
          <div key={m.name} role="listitem" className="flex flex-col items-center gap-2" title={`${m.name}: ${formatNumber(m.fund)} USDC ${m.signed ? "depositados" : "pendientes"}`}>
            <div className="relative flex h-40 items-end">
              {!m.signed && (
                <ValuePill className="absolute -top-1 left-1/2 -translate-x-1/2 -translate-y-full">falta {formatNumber(m.fund)}</ValuePill>
              )}
              <div
                className={cn(
                  "w-9 rounded-full",
                  m.signed
                    ? "bg-gradient-to-b from-cream to-[#9d9180] motion-safe:animate-[grow_700ms_cubic-bezier(0.16,1,0.3,1)_both] origin-bottom"
                    : "border border-dashed border-muted-foreground/40 bg-track/60",
                )}
                style={{ height: `${h}%` }}
              />
            </div>
            <span className="text-[10px] font-medium tracking-[0.08em] text-muted-foreground uppercase">{m.short}</span>
            <span className="sr-only">{m.signed ? "firmó y depositó" : "pendiente"}</span>
          </div>
        );
      })}
    </div>
  );
}
