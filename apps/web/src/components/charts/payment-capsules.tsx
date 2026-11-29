import { ValuePill } from "@/components/brand/viz-card";

/** Historial de cobros por certificado: cápsulas tenues y la última resaltada en crema con su valor. */
export function PaymentCapsules({
  payments,
}: {
  payments: { label: string; amount: number }[];
}) {
  const max = Math.max(...payments.map((p) => p.amount));
  const last = payments.length - 1;
  const k = (n: number) => `${Math.round(n / 1000)}k`;
  return (
    <div
      className="flex h-44 items-end justify-between gap-1.5"
      role="list"
      aria-label="Cobros por certificado de obra"
    >
      {payments.map((p, i) => (
        <div
          key={p.label}
          role="listitem"
          className="group flex flex-1 flex-col items-center gap-2"
          title={`${p.label}: ${p.amount.toLocaleString("es-AR")} USDC`}
        >
          <div className="flex h-36 w-full items-end justify-center">
            <div
              className={
                i === last
                  ? "relative w-full max-w-4 origin-bottom rounded-full bg-gradient-to-b from-cream to-[#b4b1aa] motion-safe:animate-[grow_700ms_cubic-bezier(0.16,1,0.3,1)_both]"
                  : "relative w-full max-w-4 origin-bottom rounded-full bg-gradient-to-b from-[#2a2a2e] to-[#1a1a1c] transition-colors group-hover:from-[#3d3d42] motion-safe:animate-[grow_600ms_cubic-bezier(0.16,1,0.3,1)_both]"
              }
              style={{
                height: `${(p.amount / max) * 100}%`,
                animationDelay: `${250 + i * 55}ms`,
              }}
            >
              {i === last ? (
                <ValuePill className="absolute bottom-full left-1/2 mb-2 -translate-x-1/2 motion-safe:animate-[pop_400ms_cubic-bezier(0.16,1,0.3,1)_both] [animation-delay:900ms]">
                  {k(p.amount)}
                </ValuePill>
              ) : (
                <ValuePill className="pointer-events-none absolute bottom-full left-1/2 mb-2 -translate-x-1/2 opacity-0 transition-opacity duration-200 group-hover:opacity-100">
                  {k(p.amount)}
                </ValuePill>
              )}
            </div>
          </div>
          <span
            className={`text-[10px] font-medium ${i === last ? "text-foreground" : "text-muted-foreground"}`}
          >
            {p.label}
          </span>
        </div>
      ))}
    </div>
  );
}
