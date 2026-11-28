import { ArrowDownRight, ArrowUpRight } from "lucide-react";
import { cn } from "@/lib/utils";

/** Tarjeta "número primero": etiqueta chica, cifra grande, delta opcional y un gráfico abajo. */
export function StatCard({
  label,
  value,
  delta,
  className,
  children,
}: {
  label: string;
  value: React.ReactNode;
  delta?: { text: string; good: boolean };
  className?: string;
  children?: React.ReactNode;
}) {
  return (
    <section className={cn("flex flex-col gap-3 rounded-2xl bg-card p-5", className)}>
      <h3 className="text-xs text-muted-foreground">{label}</h3>
      <div className="flex items-baseline gap-2">
        <span className="tabular text-3xl font-semibold tracking-tight">{value}</span>
        {delta && (
          <span className={cn("inline-flex items-center gap-0.5 text-xs font-medium", delta.good ? "text-ok" : "text-bad")}>
            {delta.text}
            {delta.good ? <ArrowUpRight className="size-3.5" aria-hidden /> : <ArrowDownRight className="size-3.5" aria-hidden />}
          </span>
        )}
      </div>
      {children}
    </section>
  );
}
