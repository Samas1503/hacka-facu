import { formatNumber, memberColor } from "@/lib/format";

export type CascadeInput = {
  amount: number;
  fee: number;
  reserve: number;
  shares: { name: string; amount: number }[];
};

type Step = { label: string; value: number; from: number; to: number; color: string };

/**
 * Cobro en cascada: pago de la minera → comisión → reserva de gastos comunes → socios.
 * Waterfall descendente: cada barra flota desde donde terminó la anterior, y la última llega a 0.
 */
export function CascadeWaterfall({ amount, fee, reserve, shares }: CascadeInput) {
  const steps: Step[] = [{ label: "Pago minera", value: amount, from: 0, to: amount, color: "#8a8a8a" }];
  let level = amount;
  const push = (label: string, value: number, color: string) => {
    steps.push({ label, value, from: level - value, to: level, color });
    level -= value;
  };
  push("Comisión", fee, "#5c5c5c");
  push("Reserva", reserve, "#5c5c5c");
  shares.forEach((s, i) => push(s.name, s.amount, memberColor(i)));

  const W = 96;
  const H = 180;
  const top = 22;
  const y = (v: number) => top + (1 - v / amount) * (H - top);
  const barW = 40;

  return (
    <svg viewBox={`0 0 ${steps.length * W} ${H + 34}`} className="w-full" role="img" aria-label="Reparto en cascada del pago">
      {/* línea base */}
      <line x1={0} x2={steps.length * W} y1={H} y2={H} stroke="var(--border)" strokeWidth={1} />
      {steps.map((s, i) => {
        const x = i * W + (W - barW) / 2;
        const y1 = y(s.to);
        const h = Math.max(y(s.from) - y1, 2);
        return (
          <g key={s.label} className="group">
            <title>{`${s.label}: ${formatNumber(s.value)} USDC`}</title>
            {/* conector punteado con la barra siguiente */}
            {i < steps.length - 1 && (
              <line
                x1={x + barW}
                x2={(i + 1) * W + (W - barW) / 2}
                y1={y(s.from)}
                y2={y(s.from)}
                stroke="var(--muted-foreground)"
                strokeOpacity={0.4}
                strokeDasharray="3 3"
              />
            )}
            <rect
              x={x}
              y={y1}
              width={barW}
              height={h}
              rx={4}
              fill={s.color}
              className="origin-bottom transition-opacity group-hover:opacity-80 motion-safe:animate-[grow_600ms_ease-out_both]"
              style={{ animationDelay: `${i * 120}ms`, transformBox: "fill-box" }}
            />
            <text x={x + barW / 2} y={y1 - 6} textAnchor="middle" className="tabular fill-foreground font-mono text-[11px]">
              {i === 0 ? formatNumber(s.value) : `−${formatNumber(s.value)}`}
            </text>
            <text x={x + barW / 2} y={H + 18} textAnchor="middle" className="fill-muted-foreground text-[11px]">
              {s.label.length > 12 ? `${s.label.slice(0, 11)}…` : s.label}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
