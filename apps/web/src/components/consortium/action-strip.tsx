"use client";

import { Clock, PenLine } from "lucide-react";
import { useSyncExternalStore } from "react";
import { useRole } from "@/components/layout/role-context";
import { formatUsdc } from "@/lib/format";

/** Lo mínimo que necesita el strip: deadline y socios con firma. */
export type StripConsortium = {
  deadline: string;
  members: {
    roleId: string;
    name: string;
    fund: number;
    state: "signed" | "pending";
  }[];
};

function subscribeClock(cb: () => void) {
  const t = setInterval(cb, 1000);
  return () => clearInterval(t);
}

function useCountdown(deadline: string) {
  // Segundo actual como snapshot: estable dentro del mismo segundo, null en el servidor.
  const now = useSyncExternalStore<number | null>(
    subscribeClock,
    () => Math.floor(Date.now() / 1000) * 1000,
    () => null,
  );
  if (now === null) return null;
  const ms = new Date(deadline).getTime() - now;
  if (ms <= 0)
    return { expired: true, text: "Venció", head: "Venció", sec: "" };
  const h = Math.floor(ms / 3_600_000);
  const m = Math.floor((ms % 3_600_000) / 60_000);
  const s = Math.floor((ms % 60_000) / 1000);
  const pad = (n: number) => String(n).padStart(2, "0");
  return {
    expired: false,
    text: `${pad(h)}:${pad(m)}:${pad(s)}`,
    head: `${pad(h)}:${pad(m)}:`,
    sec: pad(s),
  };
}

/** Qué tiene que pasar ahora, para el rol activo, y cuánto tiempo queda. */
export function ActionStrip({
  consortium,
  onSign,
  onRefund,
}: {
  consortium: StripConsortium;
  /** Click en "Firmar y depositar" (socio pendiente, plazo abierto). */
  onSign?: () => void;
  /** Click en "Ejecutar reembolso" (plazo vencido). */
  onRefund?: () => void;
}) {
  const { role } = useRole();
  const left = useCountdown(consortium.deadline);
  const pending = consortium.members.filter((m) => m.state === "pending");
  const me = consortium.members.find((m) => m.roleId === role.id);
  const mustSign = me?.state === "pending";

  let message: string;
  if (left?.expired)
    message =
      "El plazo venció sin todas las firmas. Cualquiera puede ejecutar el reembolso: cada socio recupera el 100%.";
  else if (mustSign)
    message = `Te toca firmar el contrato y depositar ${formatUsdc(me.fund)} en el Fondo Común.`;
  else if (me)
    message = `Ya firmaste. Falta ${pending.map((m) => m.name).join(" y ")}.`;
  else
    message = `Esperando la firma de ${pending.map((m) => m.name).join(" y ")}.`;

  return (
    <div className="flex flex-col gap-4 rounded-xl bg-background/60 p-4 sm:flex-row sm:items-center">
      <div className="flex items-center gap-3">
        <Clock className="size-5 shrink-0 text-muted-foreground" aria-hidden />
        <div className="flex flex-col">
          <span className="text-xs text-muted-foreground">
            {left?.expired ? "Plazo" : "Cierra en"}
          </span>
          <span
            className="font-mono text-xl font-medium tracking-tight"
            aria-live="off"
          >
            {left ? (
              <>
                {left.head}
                <span
                  key={left.sec}
                  className="inline-block motion-safe:animate-[digit-in_350ms_cubic-bezier(0.16,1,0.3,1)]"
                >
                  {left.sec}
                </span>
              </>
            ) : (
              "--:--:--"
            )}
          </span>
        </div>
      </div>
      <p
        key={message}
        className="text-sm text-muted-foreground motion-safe:animate-[fadein_300ms_ease-out] sm:flex-1 sm:border-l sm:border-border sm:pl-4"
      >
        {message}
      </p>
      {mustSign && !left?.expired && (
        <button
          type="button"
          onClick={onSign}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-action px-4 py-2.5 text-sm font-medium text-primary-foreground transition-[filter] hover:brightness-110 active:brightness-95"
        >
          <PenLine className="size-4" aria-hidden />
          Firmar y depositar
        </button>
      )}
      {left?.expired && (
        <button
          type="button"
          onClick={onRefund}
          className="rounded-lg bg-secondary px-4 py-2.5 text-sm font-medium hover:bg-track"
        >
          Ejecutar reembolso
        </button>
      )}
    </div>
  );
}
