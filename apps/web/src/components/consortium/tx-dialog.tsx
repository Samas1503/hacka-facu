"use client";

import { Dialog } from "@base-ui/react/dialog";
import {
  CircleCheck,
  CircleDashed,
  Loader2,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { OnchainLink } from "@/components/brand/onchain-link";
import { formatUsdc } from "@/lib/format";
import { cn } from "@/lib/utils";

export type TxExecutor = (action: PendingAction) => Promise<string>;

export type PendingAction = {
  /** Acción del programa on-chain (POST /api/consortia/:id/tx/:action). */
  kind: "sign-fund" | "withdraw" | "refund" | "outcome" | "release";
  title: string;
  /** Qué hace la transacción, en criollo. */
  description: string;
  /** Monto que se mueve (USDC). 0 = sin transferencia. */
  amount?: number;
  /** Detalle extra, una línea por ítem. */
  lines?: string[];
  /** Para outcome: adjudicado o no. */
  awarded?: boolean;
  /** Firma simulada de la tx que se va a "mandar". */
  sig: string;
};

const STAGES = [
  "Preparando la transacción",
  "Firmando con la wallet",
  "Confirmando en Devnet",
] as const;

const STAGE_MS = 450;

/**
 * Modal de confirmación de toda acción on-chain: muestra la red, el monto y
 * qué hace, y después el progreso preparando → firmando → confirmando → listo.
 * Cuando recibe `execute`, corre el flujo real prepare → sign → submit → confirm.
 */
export function TxDialog({
  pending,
  execute,
  onDone,
  onClose,
}: {
  pending: PendingAction | null;
  /** Prepara/firma/envía/confirma la tx real y devuelve su signature. */
  execute?: TxExecutor;
  /** Se llama una sola vez cuando la tx queda "confirmada". */
  onDone: (action: PendingAction) => void;
  /** Cerrar (solo habilitado en review o done, no mientras corre). */
  onClose: () => void;
}) {
  return (
    <Dialog.Root
      open={pending !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-40 bg-black/70 backdrop-blur-sm motion-safe:animate-[fadein_200ms_ease-out]" />
        <Dialog.Popup
          className="fixed inset-0 z-50 grid place-items-center p-4"
          onClick={(e) => {
            // click en el overlay (fuera de la tarjeta) = cancelar/cerrar
            if (e.target === e.currentTarget) onClose();
          }}
        >
          {pending && (
            // key por firma: cada acción nueva reinicia el flujo.
            <Flow key={`${pending.kind}-${pending.sig}`} pending={pending} execute={execute} onDone={onDone} onClose={onClose} />
          )}
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function Flow({
  pending,
  execute,
  onDone,
  onClose,
}: {
  pending: PendingAction;
  execute?: TxExecutor;
  onDone: (action: PendingAction) => void;
  onClose: () => void;
}) {
  // 0 = revisión · 1..3 = etapas en curso · 4 = listo
  const [stage, setStage] = useState(0);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(
    () => () => timers.current.forEach((t) => clearTimeout(t)),
    [],
  );

  const [error, setError] = useState<string | null>(null);
  const start = () => {
    setError(null);
    if (!execute) {
      setStage(1);
      timers.current.push(setTimeout(() => setStage(2), STAGE_MS));
      timers.current.push(setTimeout(() => setStage(3), STAGE_MS * 2));
      timers.current.push(
        setTimeout(() => {
          setStage(4);
          onDone(pending);
        }, STAGE_MS * 3),
      );
      return;
    }
    setStage(1);
    void (async () => {
      try {
        setStage(2);
        const signature = await execute(pending);
        setStage(3);
        // La espera on-chain ya ocurre dentro de execute; este paso deja el estado visible.
        await new Promise((r) => setTimeout(r, 350));
        setStage(4);
        onDone({ ...pending, sig: signature });
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
        setStage(0);
      }
    })();
  };

  return (
    <div className="glass w-full max-w-md rounded-2xl p-6 motion-safe:animate-[pop-svg_250ms_cubic-bezier(0.16,1,0.3,1)_both]">
      {stage === 0 && <Review pending={pending} error={error} onConfirm={start} onClose={onClose} />}
      {stage > 0 && <Progress pending={pending} stage={stage} onClose={onClose} />}
    </div>
  );
}

function Review({
  pending,
  error,
  onConfirm,
  onClose,
}: {
  pending: PendingAction;
  error?: string | null;
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <div className="flex flex-col gap-5">
      <header className="flex items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <Dialog.Title className="text-lg font-medium tracking-tight">
            {pending.title}
          </Dialog.Title>
          <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-muted px-2.5 py-0.5 text-xs text-muted-foreground">
            <span className="size-1.5 rounded-full bg-gold" aria-hidden />
            Solana Devnet
          </span>
        </div>
        <Dialog.Close
          onClick={onClose}
          aria-label="Cerrar"
          className="grid size-8 shrink-0 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
        >
          <X className="size-4" aria-hidden />
        </Dialog.Close>
      </header>

      <Dialog.Description className="text-sm text-muted-foreground">
        {pending.description}
      </Dialog.Description>

      {pending.amount !== undefined && pending.amount > 0 && (
        <dl className="flex items-baseline justify-between rounded-xl bg-background/60 px-4 py-3">
          <dt className="text-xs font-medium tracking-[0.08em] text-muted-foreground uppercase">
            Monto
          </dt>
          <dd className="text-xl font-light tracking-tight">
            {formatUsdc(pending.amount)}
          </dd>
        </dl>
      )}

      {pending.lines && pending.lines.length > 0 && (
        <ul className="flex flex-col gap-1.5 rounded-xl bg-background/60 px-4 py-3 text-sm text-muted-foreground">
          {pending.lines.map((l) => (
            <li key={l} className="flex items-center gap-2">
              <span className="size-1 shrink-0 rounded-full bg-muted-foreground/60" aria-hidden />
              {l}
            </li>
          ))}
        </ul>
      )}

      {error && <p role="alert" className="rounded-lg bg-bad/10 px-3 py-2 text-xs text-bad">{error}</p>}

      <footer className="flex gap-2">
        <button
          type="button"
          onClick={onConfirm}
          autoFocus
          className="flex-1 rounded-lg bg-action px-4 py-2.5 text-sm font-medium text-primary-foreground transition-[filter] hover:brightness-110 active:brightness-95"
        >
          Confirmar
        </button>
        <Dialog.Close
          onClick={onClose}
          className="rounded-lg bg-secondary px-4 py-2.5 text-sm font-medium hover:bg-track"
        >
          Cancelar
        </Dialog.Close>
      </footer>
    </div>
  );
}

function Progress({
  pending,
  stage,
  onClose,
}: {
  pending: PendingAction;
  stage: number;
  onClose: () => void;
}) {
  const done = stage >= 4;
  return (
    <div className="flex flex-col gap-5" aria-live="polite">
      <Dialog.Title className="text-lg font-medium tracking-tight">
        {done ? "Listo" : pending.title}
      </Dialog.Title>
      <ol className="flex flex-col gap-3">
        {STAGES.map((label, i) => {
          const s = i + 1;
          const state = stage > s ? "done" : stage === s ? "now" : "next";
          return (
            <li key={label} className="flex items-center gap-3 text-sm">
              {state === "done" ? (
                <CircleCheck className="size-4 shrink-0 text-ok" aria-hidden />
              ) : state === "now" ? (
                <Loader2
                  className="size-4 shrink-0 text-gold motion-safe:animate-spin"
                  aria-hidden
                />
              ) : (
                <CircleDashed className="size-4 shrink-0 text-muted-foreground/50" aria-hidden />
              )}
              <span className={state === "next" ? "text-muted-foreground/60" : undefined}>
                {label}
              </span>
            </li>
          );
        })}
      </ol>
      {done && (
        <div className="flex flex-col gap-4 motion-safe:animate-[fadein_300ms_ease-out]">
          <p className="text-sm text-muted-foreground">
            La transacción quedó confirmada en Devnet.
          </p>
          <div className="flex items-center justify-between rounded-xl bg-background/60 px-4 py-3 text-sm">
            <span className="text-xs font-medium tracking-[0.08em] text-muted-foreground uppercase">
              Firma
            </span>
            <OnchainLink kind="tx" value={pending.sig} />
          </div>
          <button
            type="button"
            onClick={onClose}
            autoFocus
            className={cn(
              "rounded-lg bg-action px-4 py-2.5 text-sm font-medium text-primary-foreground transition-[filter] hover:brightness-110 active:brightness-95",
            )}
          >
            Cerrar
          </button>
        </div>
      )}
    </div>
  );
}
