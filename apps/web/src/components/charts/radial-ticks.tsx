import { CountUp } from "@/components/motion/count-up";
import { bpsToPct } from "@/lib/format";

/**
 * Anillo de ticks radiales: se encienden en crema hasta el cupo local alcanzado,
 * y un tick dorado más largo marca el mínimo exigido.
 */
export function RadialTicks({
  valueBps,
  thresholdBps,
  label,
  live = false,
}: {
  valueBps: number;
  thresholdBps: number;
  label: string;
  /** En vivo (Sala de Armado): sin stagger de entrada y el número refleja el valor al instante. */
  live?: boolean;
}) {
  const N = 96;
  const C = 110;
  const R = 70;
  const lit = Math.round((valueBps / 10000) * N);
  const mark = Math.round((thresholdBps / 10000) * N);
  // Debajo del mínimo exigido los ticks prendidos se ven en rojo (alerta).
  const below = valueBps < thresholdBps;
  // largos "orgánicos" pero deterministas
  const len = (i: number) =>
    10 + 8 * Math.abs(Math.sin(i * 1.7) * Math.cos(i * 0.6));

  return (
    <svg
      viewBox={`0 0 ${C * 2} ${C * 2}`}
      className="mx-auto w-full max-w-56"
      role="img"
      aria-label={`${label}: ${bpsToPct(valueBps)}, mínimo ${bpsToPct(thresholdBps)}`}
    >
      {Array.from({ length: N }, (_, i) => {
        const a = (i / N) * Math.PI * 2 - Math.PI / 2;
        const isMark = i === mark;
        const on = i < lit;
        const l = isMark ? 26 : on ? len(i) + 6 : len(i) * 0.7;
        const r0 = R + 4;
        // Redondeo a 2 decimales: SSR y cliente serializan floats distinto
        // y el SVG atributo dispara un hydration mismatch sin esto.
        const f = (n: number) => Math.round(n * 100) / 100;
        return (
          <line
            key={i}
            x1={f(C + Math.cos(a) * r0)}
            y1={f(C + Math.sin(a) * r0)}
            x2={f(C + Math.cos(a) * (r0 + l))}
            y2={f(C + Math.sin(a) * (r0 + l))}
            stroke={
              isMark
                ? "var(--gold)"
                : on
                  ? below
                    ? "var(--bad)"
                    : "var(--cream)"
                  : "var(--track)"
            }
            strokeWidth={isMark ? 2.5 : 1.6}
            strokeLinecap="round"
            className={
              isMark
                ? "motion-safe:animate-[mark-pulse_900ms_ease-in-out_2]"
                : on
                  ? "motion-safe:animate-[tick-on_380ms_ease-out_both]"
                  : "motion-safe:animate-[fadein_600ms_ease-out_both]"
            }
            style={{
              animationDelay: live
                ? "0ms"
                : isMark
                  ? `${300 + lit * 14}ms`
                  : on
                    ? `${300 + i * 14}ms`
                    : "150ms",
            }}
          />
        );
      })}
      <text
        x={C}
        y={C - 14}
        textAnchor="middle"
        className="fill-muted-foreground text-[9px] font-medium tracking-[0.12em] uppercase"
      >
        {label}
      </text>
      <text
        x={C}
        y={C + 18}
        textAnchor="middle"
        className={`text-[34px] font-light tracking-tight ${below ? "fill-bad" : "fill-foreground"}`}
      >
        {live ? (
          `${(valueBps / 100).toLocaleString("es-AR", { maximumFractionDigits: 1 })}%`
        ) : (
          <CountUp
            value={valueBps / 100}
            delay={300}
            duration={lit * 14 + 300}
            suffix="%"
          />
        )}
      </text>
    </svg>
  );
}
