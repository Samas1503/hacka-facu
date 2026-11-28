import { Check } from "lucide-react";
import { cn } from "@/lib/utils";

const STEPS = [
  { id: "DRAFT", label: "Armado" },
  { id: "OPEN", label: "Firma y fondeo" },
  { id: "SEALED", label: "Sellado" },
  { id: "AWARDED", label: "Adjudicado" },
  { id: "COLLECTING", label: "Cobros" },
] as const;

/** Ciclo de vida del consorcio (espejo de la máquina de estados on-chain). */
export function LifecycleSteps({
  current,
}: {
  current: (typeof STEPS)[number]["id"];
}) {
  const idx = STEPS.findIndex((s) => s.id === current);
  return (
    <ol
      className="flex items-center gap-2 overflow-x-auto text-sm"
      aria-label="Etapas del consorcio"
    >
      {STEPS.map((s, i) => {
        const done = i < idx;
        const now = i === idx;
        return (
          <li
            key={s.id}
            className="flex shrink-0 items-center gap-2"
            aria-current={now ? "step" : undefined}
          >
            {i > 0 && (
              <span
                className={cn(
                  "h-px w-6 md:w-10",
                  done || now ? "bg-foreground/40" : "bg-track",
                )}
                aria-hidden
              />
            )}
            <span
              className={cn(
                "grid size-5 place-items-center rounded-full text-[11px]",
                done && "bg-foreground/90 text-background",
                now &&
                  "bg-action text-primary-foreground motion-safe:animate-[soft-ping_2.4s_ease-out_infinite]",
                !done && !now && "border border-track text-muted-foreground",
              )}
            >
              {done ? (
                <Check className="size-3" strokeWidth={3} aria-hidden />
              ) : (
                i + 1
              )}
            </span>
            <span
              className={cn(
                now ? "font-medium text-foreground" : "text-muted-foreground",
              )}
            >
              {s.label}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
