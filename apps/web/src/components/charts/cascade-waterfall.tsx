import { formatNumber, formatUsdc, memberColor } from "@/lib/format";

export type CascadeInput = {
  amount: number;
  fee: number;
  reserve: number;
  shares: { name: string; amount: number }[];
};

type Step = {
  label: string;
  sub: string;
  value: number;
  from: number;
  to: number;
  color: string;
};

/** Parte un nombre en dos líneas para el eje (sin truncar). */
function twoLines(name: string): [string, string] {
  const words = name.split(" ");
  if (words.length === 1) return [name, ""];
  const mid = Math.ceil(words.length / 2);
  return [words.slice(0, mid).join(" "), words.slice(mid).join(" ")];
}

/**
 * Cobro en cascada: pago de la minera → comisión → reserva de gastos comunes → socios.
 * Cada barra flota desde donde terminó la anterior; la última llega a 0.
 */
export function CascadeWaterfall({
  amount,
  fee,
  reserve,
  shares,
}: CascadeInput) {
  const steps: Step[] = [
    {
      label: "Pago de la minera",
      sub: "",
      value: amount,
      from: 0,
      to: amount,
      color: "#6f6a64",
    },
  ];
  let level = amount;
  const push = (label: string, sub: string, value: number, color: string) => {
    steps.push({ label, sub, value, from: level - value, to: level, color });
    level -= value;
  };
  push(
    "Comisión",
    `${((fee / amount) * 100).toLocaleString("es-AR")}%`,
    fee,
    "#8d8780",
  );
  push(
    "Reserva gastos",
    `${((reserve / (amount - fee)) * 100).toLocaleString("es-AR")}%`,
    reserve,
    "#8d8780",
  );
  shares.forEach((s, i) => push(s.name, "", s.amount, memberColor(i)));

  const COL = 110;
  const BAR = 44;
  const H = 200;
  const TOP = 26;
  const y = (v: number) => TOP + (1 - v / amount) * (H - TOP);
  const width = steps.length * COL;

  const distributed = shares.reduce((a, x) => a + x.amount, 0);

  return (
    <div className="flex flex-col gap-6 xl:flex-row xl:items-end">
      <div className="-mx-1 min-w-0 flex-1 overflow-x-auto px-1">
        <svg
          viewBox={`0 0 ${width} ${H + 46}`}
          width={width}
          height={H + 46}
          className="max-w-none"
          role="img"
          aria-labelledby="cascade-title"
        >
          <title id="cascade-title">
            {`Reparto de ${formatNumber(amount)} USDC: ${steps
              .slice(1)
              .map((s) => `${s.label} ${formatNumber(s.value)}`)
              .join(", ")}`}
          </title>
          <line x1={0} x2={width} y1={H} y2={H} stroke="var(--track)" />
          {steps.map((s, i) => {
            const x = i * COL + (COL - BAR) / 2;
            const y1 = y(s.to);
            const h = Math.max(y(s.from) - y1, 3);
            const [l1, l2] = twoLines(s.label);
            return (
              <g key={s.label} className="group">
                <title>{`${s.label}: ${formatNumber(s.value)} USDC`}</title>
                {i < steps.length - 1 && (
                  <line
                    x1={x + BAR}
                    x2={(i + 1) * COL + (COL - BAR) / 2}
                    y1={y(s.from)}
                    y2={y(s.from)}
                    stroke="var(--muted-foreground)"
                    strokeOpacity={0.35}
                    strokeDasharray="2 3"
                  />
                )}
                <rect
                  x={x}
                  y={y1}
                  width={BAR}
                  height={h}
                  rx={4}
                  fill={s.color}
                  className="motion-safe:animate-[grow_700ms_cubic-bezier(0.16,1,0.3,1)_both] group-hover:brightness-110"
                  style={{
                    animationDelay: `${i * 90}ms`,
                    transformBox: "fill-box",
                    transformOrigin: "bottom",
                  }}
                />
                <text
                  x={x + BAR / 2}
                  y={y1 - 8}
                  textAnchor="middle"
                  className="fill-foreground text-[12px] font-medium"
                >
                  {i === 0
                    ? formatNumber(s.value)
                    : `−${formatNumber(s.value)}`}
                </text>
                <text
                  x={x + BAR / 2}
                  y={H + 18}
                  textAnchor="middle"
                  className="fill-muted-foreground text-[12px]"
                >
                  <tspan x={x + BAR / 2}>{l1}</tspan>
                  {(l2 || s.sub) && (
                    <tspan x={x + BAR / 2} dy={15}>
                      {l2 || s.sub}
                    </tspan>
                  )}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
      <dl className="grid shrink-0 grid-cols-2 gap-x-6 gap-y-3 text-sm sm:grid-cols-4 xl:w-56 xl:grid-cols-1">
        <div>
          <dt className="text-muted-foreground">Comisión</dt>
          <dd className="font-medium">{formatUsdc(fee)}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Reserva gastos comunes</dt>
          <dd className="font-medium">{formatUsdc(reserve)}</dd>
        </div>
        <div className="col-span-2 sm:col-span-2 xl:col-span-1">
          <dt className="text-muted-foreground">Repartido a los socios</dt>
          <dd className="text-lg font-medium">{formatUsdc(distributed)}</dd>
        </div>
      </dl>
    </div>
  );
}
