import { Check, CircleDashed, CircleX, Lock, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

const STEPS = [
  { id: "DRAFT", label: "Armado" },
  { id: "OPEN", label: "Firma y fondeo" },
  { id: "SEALED", label: "Sellado" },
  { id: "AWARDED", label: "Adjudicado" },
  { id: "COLLECTING", label: "Cobros" },
] as const;

type StepId = (typeof STEPS)[number]["id"];
type TerminalId = "LOST" | "REFUNDED" | "CLOSED";

const TERMINAL: Record<TerminalId, { label: string; icon: LucideIcon }> = {
  LOST: { label: "No adjudicado", icon: CircleX },
  REFUNDED: { label: "Reembolsado", icon: CircleDashed },
  CLOSED: { label: "Cerrado", icon: Lock },
};

// Etapas ya superadas al llegar a cada estado terminal.
const TERMINAL_PREFIX: Record<TerminalId, StepId[]> = {
  REFUNDED: ["DRAFT", "OPEN"],
  LOST: ["DRAFT", "OPEN", "SEALED"],
  CLOSED: ["DRAFT", "OPEN", "SEALED", "AWARDED", "COLLECTING"],
};

type Item =
  | { kind: "step"; id: StepId; label: string; state: "done" | "now" | "next" }
  | { kind: "terminal"; id: TerminalId; label: string; icon: LucideIcon };

function items(current: StepId | TerminalId, viaLost: boolean): Item[] {
  if (current in TERMINAL) {
    const t = current as TerminalId;
    const prefix =
      t === "CLOSED" && viaLost
        ? (["DRAFT", "OPEN", "SEALED", "LOST"] as const)
        : TERMINAL_PREFIX[t];
    return [
      ...prefix.map((id) =>
        id === "LOST"
          ? {
              kind: "terminal" as const,
              id: "LOST" as const,
              label: TERMINAL.LOST.label,
              icon: TERMINAL.LOST.icon,
            }
          : {
              kind: "step" as const,
              id,
              label: STEPS.find((s) => s.id === id)!.label,
              state: "done" as const,
            },
      ),
      { kind: "terminal", id: t, label: TERMINAL[t].label, icon: TERMINAL[t].icon },
    ];
  }
  const idx = STEPS.findIndex((s) => s.id === current);
  return STEPS.map((s, i) => ({
    kind: "step",
    id: s.id,
    label: s.label,
    state: i < idx ? "done" : i === idx ? "now" : "next",
  }));
}

/** Ciclo de vida del consorcio (espejo de la máquina de estados on-chain). */
export function LifecycleSteps({
  current,
  viaLost = false,
}: {
  current: StepId | TerminalId;
  /** Para CLOSED: true si se llegó desde No adjudicado (salta Adjudicado/Cobros). */
  viaLost?: boolean;
}) {
  const list = items(current, viaLost);
  return (
    <ol
      className="flex items-center gap-2 overflow-x-auto text-sm"
      aria-label="Etapas del consorcio"
    >
      {list.map((s, i) => {
        const now =
          (s.kind === "step" && s.state === "now") || s.kind === "terminal";
        const done = s.kind === "step" && s.state === "done";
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
                s.kind === "step" &&
                  s.state === "now" &&
                  "bg-action text-primary-foreground motion-safe:animate-[soft-ping_2.4s_ease-out_infinite]",
                s.kind === "step" &&
                  s.state === "next" &&
                  "border border-track text-muted-foreground",
                s.kind === "terminal" && "bg-muted text-muted-foreground",
              )}
            >
              {s.kind === "terminal" ? (
                <s.icon className="size-3" strokeWidth={2.5} aria-hidden />
              ) : done ? (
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
