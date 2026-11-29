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
    <section className={cn("glass rounded-xs p-5 md:p-6", className)}>
      <header className="-mx-5 mb-5 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-border px-5 pb-4 md:-mx-6 md:px-6">
        <h2 className="text-[15px] font-medium tracking-[-0.01em] text-foreground">{title}</h2>
        {aside && <div className="font-mono text-[12px] text-muted-foreground">{aside}</div>}
      </header>
      {children}
    </section>
  );
}
