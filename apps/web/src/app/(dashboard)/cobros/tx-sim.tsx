"use client";

import { CircleCheck, CircleDashed, LoaderCircle } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { OnchainLink } from "@/components/brand/onchain-link";

export type TxPhase =
  | "idle"
  | "preparing"
  | "signing"
  | "confirming"
  | "done"
  | "error";

const B58 = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";

/** Firma con forma base58 para la demo (no es una tx real). */
export function fakeSignature() {
  return Array.from(
    { length: 87 },
    () => B58[Math.floor(Math.random() * B58.length)],
  ).join("");
}

const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Simula el useTxFlow real (~1,5 s): preparando → firmando → confirmando → listo.
 * TODO(api|chain): reemplazar por POST /api/consortia/:id/payments/prepare →
 * firma de la wallet → POST /api/tx/confirm (arquitectura.md §4).
 */
export function useSimulatedTx() {
  const [phase, setPhase] = useState<TxPhase>("idle");
  const [signature, setSignature] = useState<string | null>(null);
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const run = useCallback(async () => {
    setSignature(null);
    setPhase("preparing");
    await delay(400);
    if (!alive.current) return null;
    setPhase("signing");
    await delay(450);
    if (!alive.current) return null;
    setPhase("confirming");
    await delay(650);
    if (!alive.current) return null;
    const sig = fakeSignature();
    setSignature(sig);
    setPhase("done");
    return sig;
  }, []);

  const reset = useCallback(() => {
    setPhase("idle");
    setSignature(null);
  }, []);

  return {
    phase,
    signature,
    run,
    reset,
    busy: phase === "preparing" || phase === "signing" || phase === "confirming",
  };
}

const STEPS = [
  { phase: "preparing" as const, label: "Preparando la transacción" },
  { phase: "signing" as const, label: "Firmando con la wallet" },
  { phase: "confirming" as const, label: "Confirmando en Devnet" },
];

/** Feedback del flujo de tx simulada con el estado en curso en dorado. */
export function TxSteps({
  phase,
  signature,
}: {
  phase: TxPhase;
  signature: string | null;
}) {
  if (phase === "idle") return null;
  const idx = STEPS.findIndex((s) => s.phase === phase);
  const done = phase === "done";
  return (
    <div className="flex flex-col gap-2 rounded-xl bg-background/60 p-3.5">
      <ul className="flex flex-col gap-1.5" aria-live="polite">
        {STEPS.map((s, i) => {
          const state = done || i < idx ? "done" : i === idx ? "now" : "next";
          return (
            <li
              key={s.phase}
              className={`flex items-center gap-2 text-xs motion-safe:animate-[fadein_250ms_ease-out] ${
                state === "now"
                  ? "text-gold"
                  : state === "done"
                    ? "text-muted-foreground"
                    : "text-muted-foreground/50"
              }`}
            >
              {state === "done" ? (
                <CircleCheck className="size-3.5" aria-hidden />
              ) : state === "now" ? (
                <LoaderCircle
                  className="size-3.5 motion-safe:animate-spin"
                  aria-hidden
                />
              ) : (
                <CircleDashed className="size-3.5" aria-hidden />
              )}
              {s.label}
            </li>
          );
        })}
      </ul>
      {done && signature && (
        <p className="flex items-center gap-2 border-t border-border pt-2 text-xs text-ok motion-safe:animate-[fadein_250ms_ease-out]">
          <CircleCheck className="size-3.5 shrink-0" aria-hidden />
          <span>Listo.</span>
          <OnchainLink kind="tx" value={signature}>
            Ver tx en Solscan
          </OnchainLink>
        </p>
      )}
    </div>
  );
}
