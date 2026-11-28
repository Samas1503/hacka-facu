import { formatNumber } from "@/lib/format";

export type CascadeInput = {
  amount: number;
  fee: number;
  reserve: number;
  shares: { name: string; amount: number }[];
};

type Step = {
  label: string;
  value: number;
  from: number;
  to: number;
  tone: "total" | "cut" | "member";
};

/**
 * Cobro en cascada como tallos: cada tallo va de donde quedó el saldo hasta donde queda después del descuento.
 * Total en crema medio, descuentos tenues, socios en crema pleno.
 */
export function CascadeStems({ amount, fee, reserve, shares }: CascadeInput) {
  const steps: Step[] = [
    { label: "Pago", value: amount, from: 0, to: amount, tone: "total" },
  ];
  let level = amount;
  const push = (label: string, value: number, tone: Step["tone"]) => {
    steps.push({ label, value, from: level - value, to: level, tone });
    level -= value;
  };
  push("Comisión", fee, "cut");
  push("Reserva", reserve, "cut");
  shares.forEach((s) => push(s.name.split(" ")[0], s.amount, "member"));

  const COL = 92;
  const H = 190;
  const TOP = 30;
  const W = steps.length * COL;
  const y = (v: number) => TOP + (1 - v / amount) * (H - TOP);
  const stroke = {
    total: "#a89b88",
    cut: "#5a5249",
    member: "var(--cream)",
  } as const;

  return (
    <div className="-mx-1 overflow-x-auto px-1">
      <svg
        viewBox={`0 0 ${W} ${H + 30}`}
        width={W}
        height={H + 30}
        className="mx-auto max-w-none"
        role="img"
        aria-label={`Reparto de ${formatNumber(amount)} USDC en cascada`}
      >
        {/* base punteada */}
        {Array.from({ length: Math.floor(W / 6) }, (_, i) => (
          <circle key={i} cx={i * 6 + 3} cy={H} r={0.9} fill="var(--track)" />
        ))}
        {steps.map((s, i) => {
          const cx = i * COL + COL / 2;
          const yTop = y(s.to);
          const yBot = Math.max(y(s.from), yTop + 3);
          return (
            <g key={s.label} className="group">
              <title>{`${s.label}: ${formatNumber(s.value)} USDC`}</title>
              <line
                x1={cx}
                x2={cx}
                y1={yBot}
                y2={yTop}
                stroke={stroke[s.tone]}
                strokeWidth={2}
                strokeLinecap="round"
                pathLength={1}
                strokeDasharray={1}
                className="motion-safe:animate-[draw_600ms_cubic-bezier(0.16,1,0.3,1)_both]"
                style={{ animationDelay: `${400 + i * 140}ms` }}
              />
              <circle
                cx={cx}
                cy={yTop}
                r={3.5}
                fill={stroke[s.tone]}
                className="transition-[r] group-hover:[r:5] motion-safe:animate-[pop-svg_300ms_cubic-bezier(0.16,1,0.3,1)_both]"
                style={{
                  animationDelay: `${700 + i * 140}ms`,
                  transformBox: "fill-box",
                  transformOrigin: "center",
                }}
              />
              <text
                x={cx}
                y={yTop - 10}
                textAnchor="middle"
                className="fill-foreground text-[12px]"
              >
                {i === 0 ? formatNumber(s.value) : `−${formatNumber(s.value)}`}
              </text>
              <text
                x={cx}
                y={H + 18}
                textAnchor="middle"
                className="fill-muted-foreground text-[10px] font-medium tracking-[0.06em] uppercase"
              >
                {s.label}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
