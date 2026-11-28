import { ArrowUpRight } from "lucide-react";
import Link from "next/link";
import { cn } from "@/lib/utils";

export type VizStat = { label: string; value: React.ReactNode };

/** Tarjeta de gráfico: título + subtítulo + delta dorado, link de esquina, gráfico y 1–2 cifras al pie. */
export function VizCard({
  title,
  subtitle,
  delta,
  href,
  stats,
  index = 0,
  className,
  children,
}: {
  title: string;
  subtitle?: string;
  delta?: string;
  href?: string;
  stats?: VizStat[];
  index?: number;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section
      className={cn("glass reveal flex flex-col rounded-2xl p-5", className)}
      style={{ "--i": index } as React.CSSProperties}
    >
      <header className="flex items-start justify-between gap-3">
        <div className="flex flex-col">
          <h2 className="text-[15px] font-medium text-foreground">{title}</h2>
          {(subtitle || delta) && (
            <p className="flex items-center gap-2 text-[15px] text-muted-foreground">
              {subtitle}
              {delta && (
                <span className="rounded-md bg-gold/12 px-1.5 py-0.5 text-[11px] font-medium text-gold">
                  {delta}
                </span>
              )}
            </p>
          )}
        </div>
        {href && (
          <Link
            href={href}
            aria-label={`Ver detalle de ${title}`}
            className="group/arrow grid size-7 shrink-0 place-items-center rounded-full border border-border text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
          >
            <ArrowUpRight
              className="size-3.5 transition-transform duration-300 ease-out group-hover/arrow:rotate-45"
              aria-hidden
            />
          </Link>
        )}
      </header>
      <div className="flex flex-1 flex-col justify-center py-5">{children}</div>
      {stats && (
        <dl className="grid grid-cols-2 gap-4">
          {stats.map((s) => (
            <div key={s.label} className="flex flex-col gap-1">
              <dt className="text-[10px] font-medium tracking-[0.08em] text-muted-foreground uppercase">
                {s.label}
              </dt>
              <dd className="text-[26px] leading-none font-light tracking-tight text-foreground">
                {s.value}
              </dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  );
}

/** Pastilla crema para el valor resaltado de un gráfico. */
export function ValuePill({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "rounded-full bg-cream px-2 py-0.5 text-[11px] font-medium whitespace-nowrap text-primary-foreground shadow-lg",
        className,
      )}
    >
      {children}
    </span>
  );
}
