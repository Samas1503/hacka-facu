import {
  BadgeCheck,
  CircleAlert,
  CircleDashed,
  CircleX,
  Clock,
  Lock,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";

type Tone = "ok" | "bad" | "action" | "muted";

const STATUS: Record<string, { label: string; tone: Tone; icon: LucideIcon }> =
  {
    VERIFIED: { label: "Verificado", tone: "ok", icon: BadgeCheck },
    APPROVED: { label: "Aprobado", tone: "ok", icon: BadgeCheck },
    ACTIVE: { label: "Activa", tone: "ok", icon: BadgeCheck },
    SELF_DECLARED: {
      label: "Autodeclarado",
      tone: "muted",
      icon: CircleDashed,
    },
    PENDING: { label: "Pendiente", tone: "action", icon: Clock },
    PENDING_VERIFICATION: {
      label: "En revisión",
      tone: "action",
      icon: Clock,
    },
    REJECTED: { label: "Rechazada", tone: "bad", icon: CircleX },
    EXPIRED: { label: "Vencido", tone: "bad", icon: CircleAlert },
    REVOKED: { label: "Revocado", tone: "bad", icon: CircleX },
    DRAFT: { label: "Borrador", tone: "muted", icon: CircleDashed },
    OPEN: { label: "Abierto", tone: "action", icon: Clock },
    SEALED: { label: "Sellado", tone: "ok", icon: Lock },
    AWARDED: { label: "Adjudicado", tone: "ok", icon: BadgeCheck },
    LOST: { label: "No adjudicado", tone: "muted", icon: CircleX },
    REFUNDED: { label: "Reembolsado", tone: "muted", icon: CircleDashed },
    CLOSED: { label: "Cerrado", tone: "muted", icon: Lock },
  };

const TONE: Record<Tone, string> = {
  ok: "border-ok/30 text-ok",
  bad: "border-bad/30 text-bad",
  action: "border-action/25 text-action",
  muted: "border-border text-muted-foreground",
};

/** Estado siempre con ícono + texto: el color nunca carga el significado solo. */
export function StatusBadge({
  status,
  className,
}: {
  status: keyof typeof STATUS | string;
  className?: string;
}) {
  const s = STATUS[status] ?? {
    label: status,
    tone: "muted" as Tone,
    icon: CircleDashed,
  };
  const Icon = s.icon;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-xs border px-2 py-0.5 font-mono text-[11.5px]",
        TONE[s.tone],
        className,
      )}
    >
      <Icon className="size-3.5" aria-hidden />
      {s.label}
    </span>
  );
}
