import { cn } from "@/lib/utils";

/** Contenedor de sección del dashboard: título claro + acción/meta opcional a la derecha. */
export function Panel({
  title,
  aside,
  className,
  children,
}: {
  title: string;
  aside?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section className={cn("rounded-2xl bg-card p-5 md:p-6", className)}>
      <header className="mb-5 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 className="text-[15px] font-medium text-foreground">{title}</h2>
        {aside && <div className="text-sm text-muted-foreground">{aside}</div>}
      </header>
      {children}
    </section>
  );
}
