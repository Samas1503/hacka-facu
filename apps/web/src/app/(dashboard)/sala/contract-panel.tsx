"use client";

import {
  Check,
  CircleDashed,
  PenLine,
  Play,
  RotateCcw,
  Scale,
  Sparkles,
  Square,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { HashChip } from "@/components/brand/hash-chip";
import { cn } from "@/lib/utils";
import type { ContractSection, DemoCompany } from "@consorcios/shared/mocks/sala";
import type { SalaMember } from "./members-panel";

export type ContractPhase = "idle" | "generating" | "generated";

const GEN_STEPS = [
  "Leyendo los requisitos del pliego…",
  "La IA está redactando las cláusulas…",
  "Interpolando socios y participaciones…",
  "Calculando el hash del contrato…",
];

function AudioPlaceholder() {
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const raf = useRef(0);
  const t0 = useRef(0);
  const DURATION = 7000;

  useEffect(() => () => cancelAnimationFrame(raf.current), []);

  function toggle() {
    if (playing) {
      cancelAnimationFrame(raf.current);
      setPlaying(false);
      setProgress(0);
      return;
    }
    setPlaying(true);
    t0.current = performance.now();
    const step = (t: number) => {
      const p = Math.min((t - t0.current) / DURATION, 1);
      setProgress(p);
      if (p < 1) raf.current = requestAnimationFrame(step);
      else setPlaying(false);
    };
    raf.current = requestAnimationFrame(step);
  }

  return (
    <div className="flex items-center gap-3 rounded-xs bg-background/60 p-3">
      <button
        type="button"
        onClick={toggle}
        aria-label={playing ? "Detener resumen de voz" : "Escuchar resumen de voz"}
        className="grid size-9 shrink-0 place-items-center rounded-full bg-gold/15 text-gold transition-colors hover:bg-gold/25"
      >
        {playing ? (
          <Square className="size-3.5" aria-hidden />
        ) : (
          <Play className="ml-0.5 size-4" aria-hidden />
        )}
      </button>
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <div className="flex h-6 items-center gap-[3px]" aria-hidden>
          {Array.from({ length: 28 }, (_, i) => {
            const h = 6 + 16 * Math.abs(Math.sin(i * 1.3) * Math.cos(i * 0.5));
            const on = progress * 28 > i;
            return (
              <span
                key={i}
                className={cn(
                  "w-[3px] rounded-full transition-colors duration-150",
                  on ? "bg-gold" : "bg-track",
                  playing && on && "motion-safe:animate-[breathe_700ms_ease-in-out_infinite]",
                )}
                style={{
                  height: `${h}px`,
                  animationDelay: playing ? `${i * 45}ms` : "0ms",
                }}
              />
            );
          })}
        </div>
        <p className="text-[10px] text-muted-foreground">
          Resumen de voz del contrato · ElevenLabs (demo, ~7 s)
        </p>
      </div>
    </div>
  );
}

export function ContractPanel({
  phase,
  genStep,
  sections,
  contractHash,
  members,
  approvedIds,
  signingId,
  dirty,
  onGenerate,
  onApprove,
}: {
  phase: ContractPhase;
  genStep: number;
  sections: ContractSection[];
  contractHash: string | null;
  members: SalaMember[];
  approvedIds: string[];
  signingId: string | null;
  dirty: boolean;
  onGenerate: () => void;
  onApprove: (company: DemoCompany) => void;
}) {
  const approvedCount = approvedIds.length;

  return (
    <section
      className="glass reveal flex flex-col gap-4 rounded-xs p-5"
      style={{ "--i": 2 } as React.CSSProperties}
    >
      <header className="flex items-baseline justify-between gap-3">
        <h2 className="text-[15px] font-medium">Contrato UTE</h2>
        {phase === "generated" && (
          <span className="text-[11px] text-muted-foreground">
            {approvedCount} de {members.length} socios aprobó
          </span>
        )}
      </header>

      {phase === "idle" && (
        <div className="flex flex-col items-start gap-3">
          <p className="text-sm text-muted-foreground">
            La IA completa la plantilla legal de la UT (art. 1464 CCyCN) con
            los datos de la sala: socios, participaciones, fondo común,
            representante y garantías.
          </p>
          <button
            type="button"
            onClick={onGenerate}
            className="inline-flex items-center gap-2 rounded-lg bg-action px-4 py-2.5 text-sm font-medium text-primary-foreground transition-[filter] hover:brightness-110 active:brightness-95"
          >
            <Sparkles className="size-4" aria-hidden />
            Generar contrato con IA
          </button>
        </div>
      )}

      {phase === "generating" && (
        <div
          className="flex items-center gap-3 rounded-xs bg-background/60 px-4 py-3"
          role="status"
        >
          <div className="flex items-end gap-1" aria-hidden>
            {[0, 1, 2, 3].map((i) => (
              <span
                key={i}
                className="w-1 rounded-full bg-gold motion-safe:animate-[breathe_1s_ease-in-out_infinite]"
                style={{ height: `${10 + i * 4}px`, animationDelay: `${i * 160}ms` }}
              />
            ))}
          </div>
          <p
            key={genStep}
            className="text-sm text-muted-foreground motion-safe:animate-[fadein_300ms_ease-out]"
          >
            {GEN_STEPS[genStep]}
          </p>
        </div>
      )}

      {phase === "generated" && (
        <>
          {dirty && (
            <div className="flex items-center justify-between gap-3 rounded-lg bg-gold/10 px-3 py-2 text-xs text-gold">
              <span>Los datos de la sala cambiaron: regenerá el contrato.</span>
              <button
                type="button"
                onClick={onGenerate}
                className="inline-flex shrink-0 items-center gap-1 rounded-md bg-gold/20 px-2 py-1 font-medium transition-colors hover:bg-gold/30"
              >
                <RotateCcw className="size-3" aria-hidden />
                Regenerar
              </button>
            </div>
          )}

          <div className="flex max-h-96 flex-col gap-2 overflow-y-auto rounded-xs bg-background/60 p-3">
            {sections.map((s) => (
              <article
                key={s.id}
                className={cn(
                  "flex flex-col gap-1.5 rounded-lg p-3",
                  s.source === "ai" && "bg-gold/[0.07] ring-1 ring-gold/20",
                )}
              >
                <header className="flex flex-wrap items-center gap-2">
                  <h3 className="text-xs font-medium">{s.title}</h3>
                  <span
                    className={cn(
                      "rounded px-1.5 py-0.5 text-[9px] font-medium tracking-[0.06em] uppercase",
                      s.source === "template"
                        ? "bg-muted text-muted-foreground"
                        : "bg-gold/20 text-gold",
                    )}
                  >
                    {s.source === "template" ? "Plantilla legal" : "IA"}
                  </span>
                </header>
                <p className="text-xs leading-relaxed whitespace-pre-line text-muted-foreground">
                  {s.body}
                </p>
              </article>
            ))}
          </div>

          <div className="flex flex-col gap-1.5">
            <p className="text-[10px] font-medium tracking-[0.08em] text-muted-foreground uppercase">
              Hash del contrato (SHA-256)
            </p>
            {contractHash ? (
              <HashChip value={contractHash} label="sha256" />
            ) : (
              <span className="font-mono text-xs text-muted-foreground">
                calculando…
              </span>
            )}
          </div>

          <div className="flex flex-col gap-2">
            <p className="text-[10px] font-medium tracking-[0.08em] text-muted-foreground uppercase">
              Aprobación por socio
            </p>
            <ul className="flex flex-col gap-1.5">
              {members.map((m) => {
                const approved = approvedIds.includes(m.company.id);
                const signing = signingId === m.company.id;
                return (
                  <li
                    key={m.company.id}
                    className="flex items-center gap-2.5 rounded-lg bg-background/60 px-3 py-2"
                  >
                    <span
                      className={cn(
                        "grid size-5 shrink-0 place-items-center rounded-full",
                        approved
                          ? "bg-ok/15 text-ok"
                          : "bg-muted text-muted-foreground",
                      )}
                    >
                      {approved ? (
                        <Check className="size-3" aria-hidden />
                      ) : (
                        <CircleDashed className="size-3" aria-hidden />
                      )}
                    </span>
                    <span className="min-w-0 flex-1 truncate text-sm">
                      {m.company.legalName}
                    </span>
                    {approved ? (
                      <span className="shrink-0 text-xs text-ok">Aprobó</span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onApprove(m.company)}
                        disabled={signingId !== null}
                        className="inline-flex shrink-0 items-center gap-1.5 rounded-md bg-secondary px-2.5 py-1.5 text-xs font-medium transition-colors hover:bg-track disabled:pointer-events-none disabled:opacity-50"
                      >
                        {signing ? (
                          <>
                            <span
                              className="size-3 animate-spin rounded-full border border-gold border-t-transparent"
                              aria-hidden
                            />
                            Firmando…
                          </>
                        ) : (
                          <>
                            <PenLine className="size-3" aria-hidden />
                            Aprobar
                          </>
                        )}
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>

          <AudioPlaceholder />

          <p className="flex items-start gap-2 rounded-xs bg-gold/10 p-3 text-xs text-gold">
            <Scale className="mt-0.5 size-4 shrink-0" aria-hidden />
            Requiere revisión legal por un profesional matriculado. La
            aprobación con wallet no es firma digital (Ley 25.506).
          </p>
        </>
      )}
    </section>
  );
}

export { GEN_STEPS };
