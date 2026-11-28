import { Check } from "lucide-react";
import { cn } from "@/lib/utils";

export type SignatureMember = { name: string; state: "signed" | "current" | "pending" };

const FILL = { signed: "h-full bg-ok", current: "h-3/5 bg-action", pending: "h-0" } as const;
const LABEL = { signed: "firmó y depositó", current: "firmando", pending: "pendiente" } as const;

/** Firmas de los socios: un carril por socio; ✓ arriba cuando firmó y depositó. */
export function SignatureBars({ members }: { members: SignatureMember[] }) {
  return (
    <ol className="flex items-end justify-around gap-3">
      {members.map((m) => (
        <li key={m.name} className="flex flex-col items-center gap-2" title={`${m.name}: ${LABEL[m.state]}`}>
          <span className={cn("grid size-5 place-items-center rounded-full", m.state === "signed" ? "border border-ok text-ok" : "opacity-0")}>
            <Check className="size-3" aria-hidden />
          </span>
          <div className="flex h-28 w-3 items-end overflow-hidden rounded-full bg-track">
            <div className={cn("w-full rounded-full transition-[height] duration-700", FILL[m.state])} />
          </div>
          <span
            className={cn(
              "max-w-20 truncate rounded px-1.5 text-[11px]",
              m.state === "current" ? "bg-action text-primary-foreground" : "text-muted-foreground",
            )}
          >
            {m.name}
          </span>
          <span className="sr-only">{LABEL[m.state]}</span>
        </li>
      ))}
    </ol>
  );
}
