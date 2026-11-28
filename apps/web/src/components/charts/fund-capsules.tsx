import { ValuePill } from "@/components/brand/viz-card";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";

export type FundMember = {
  short: string;
  name: string;
  fund: number;
  signed: boolean;
};

/** Una cápsula por socio: llena (crema) si firmó y depositó; vacía con la pastilla de lo que falta si no. */
export function FundCapsules({ members }: { members: FundMember[] }) {
  const max = Math.max(...members.map((m) => m.fund));
  return (
    <div className="flex items-end justify-center gap-5 pt-8" role="list">
      {members.map((m, i) => {
        const h = 40 + (m.fund / max) * 60; // alto relativo al aporte
        return (
          <div
            key={m.name}
            role="listitem"
            className="group flex flex-col items-center gap-2"
            title={`${m.name}: ${formatNumber(m.fund)} USDC ${m.signed ? "depositados" : "pendientes"}`}
          >
            <div className="flex h-40 items-end">
              <div
                className={cn(
                  "relative w-9 rounded-full",
                  m.signed
                    ? "origin-bottom bg-gradient-to-b from-cream to-[#9d9180] transition-[filter] group-hover:brightness-110 motion-safe:animate-[grow_700ms_cubic-bezier(0.16,1,0.3,1)_both]"
                    : "border border-dashed border-muted-foreground/40 bg-track/60",
                )}
                style={{
                  height: `${h}%`,
                  animationDelay: `${250 + i * 110}ms`,
                }}
              >
                {m.signed ? (
                  <ValuePill className="pointer-events-none absolute bottom-full left-1/2 mb-2 -translate-x-1/2 opacity-0 transition-opacity duration-200 group-hover:opacity-100 group-hover:delay-75">
                    {formatNumber(m.fund)}
                  </ValuePill>
                ) : (
                  <ValuePill className="absolute bottom-full left-1/2 mb-2 -translate-x-1/2 motion-safe:animate-[pop_400ms_cubic-bezier(0.16,1,0.3,1)_both] [animation-delay:900ms]">
                    falta {formatNumber(m.fund)}
                  </ValuePill>
                )}
              </div>
            </div>
            <span className="text-[10px] font-medium tracking-[0.08em] text-muted-foreground uppercase">
              {m.short}
            </span>
            <span className="sr-only">
              {m.signed ? "firmó y depositó" : "pendiente"}
            </span>
          </div>
        );
      })}
    </div>
  );
}
