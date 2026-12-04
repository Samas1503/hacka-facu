"use client";

import { ArrowRight, Check, Info, RotateCcw, Sparkles, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Panel } from "@/components/brand/panel";
import { CountUp } from "@/components/motion/count-up";
import { apiErrorMessage, apiFetch } from "@/lib/api-client";
import { companyToDemoCompany } from "@/lib/api-adapters";
import { bpsToPct, memberColor } from "@/lib/format";
import { matchScore } from "@/lib/match-score";
import { cn } from "@/lib/utils";
import { ListCompaniesResponse } from "@consorcios/shared/api/companies";
import { MatchResponse, type MatchProposalView } from "@consorcios/shared/api/matching";
import { buildFallbackMatches } from "@consorcios/shared/mocks/matching";
import { demoDirectory, type DemoTender } from "@consorcios/shared/mocks/sala";

const STEPS = [
  "Filtrando empresas verificadas…",
  "La IA arma equipos para este pliego…",
  "Validando el cupo local del 30%…",
] as const;

type State =
  | { phase: "idle" }
  | { phase: "loading"; step: number }
  | { phase: "done"; proposals: MatchProposalView[]; candidates: number; viaFallback: boolean }
  | { phase: "error"; message: string };

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Matcheo de socios: propone 2–3 consorcios para el pliego y lleva el elegido a la Sala. */
export function PartnerMatches({ tender }: { tender: DemoTender }) {
  const [state, setState] = useState<State>({ phase: "idle" });
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  async function search() {
    setState({ phase: "loading", step: 0 });
    // Los pasos acompañan la espera real; nunca la alargan más de ~1,8 s.
    const ticker = (async () => {
      for (let i = 1; i < STEPS.length; i++) {
        await wait(600);
        if (alive.current) setState((s) => (s.phase === "loading" ? { phase: "loading", step: i } : s));
      }
      await wait(600);
    })();

    let result: Extract<State, { phase: "done" }> | Extract<State, { phase: "error" }>;
    try {
      const res = await apiFetch(`/api/tenders/${tender.id}/matches`, MatchResponse, { method: "POST" });
      if (res.proposals.length === 0) throw new Error("La API no devolvió propuestas");
      result = { phase: "done", proposals: res.proposals, candidates: res.candidatesCount, viaFallback: false };
    } catch (apiError) {
      // TODO(api): sacar este respaldo cuando el endpoint esté estable en la demo.
      try {
        // Directorio real si la API responde; si no, el de ejemplo (la demo nunca queda vacía).
        const directory = await apiFetch("/api/companies?limit=100", ListCompaniesResponse)
          .then((r) => r.items.map(companyToDemoCompany))
          .catch(() => demoDirectory);
        const proposals = buildFallbackMatches(directory, tender);
        result =
          proposals.length > 0
            ? { phase: "done", proposals, candidates: directory.filter((c) => c.verified).length, viaFallback: true }
            : {
                phase: "error",
                message: "No encontramos un equipo de empresas verificadas que llegue al 30% local. Verificá más empresas en el panel de la plataforma.",
              };
      } catch {
        result = { phase: "error", message: `No pudimos buscar socios: ${apiErrorMessage(apiError)}` };
      }
    }
    await ticker;
    if (alive.current) setState(result);
  }

  const scored =
    state.phase === "done"
      ? state.proposals
          .map((p) => ({ p, score: matchScore(p, tender.requiredLocalBps) }))
          .sort((a, b) => b.score.total - a.score.total || b.p.localShareBps - a.p.localShareBps)
      : [];

  return (
    <Panel
      title="Socios sugeridos"
      aside={
        state.phase === "done" ? (
          <button
            type="button"
            onClick={search}
            className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
          >
            <RotateCcw className="size-3.5" aria-hidden />
            Buscar de nuevo
          </button>
        ) : (
          "con IA"
        )
      }
      className="reveal"
    >
      {state.phase === "idle" && (
        <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="max-w-xl text-sm text-muted-foreground">
            La IA cruza este pliego con las empresas verificadas del directorio y te propone equipos que cubren los
            requisitos y llegan al {bpsToPct(tender.requiredLocalBps)} de cupo local.
          </p>
          <button
            type="button"
            onClick={search}
            className="inline-flex shrink-0 items-center gap-2 rounded-lg bg-action px-4 py-2.5 text-sm font-medium text-primary-foreground transition-[filter] hover:brightness-110 active:brightness-95"
          >
            <Sparkles className="size-4" aria-hidden />
            Buscar socios
          </button>
        </div>
      )}

      {state.phase === "loading" && (
        <ol className="flex flex-col gap-2.5" aria-live="polite">
          {STEPS.map((label, i) => (
            <li
              key={label}
              className={cn(
                "flex items-center gap-2.5 text-sm transition-colors duration-300",
                i < state.step ? "text-foreground" : i === state.step ? "text-gold" : "text-muted-foreground/50",
              )}
            >
              <span className="grid size-5 place-items-center">
                {i < state.step ? (
                  <Check className="size-4" aria-hidden />
                ) : i === state.step ? (
                  <span className="size-2 rounded-full bg-gold motion-safe:animate-[breathe_1s_ease-in-out_infinite]" />
                ) : (
                  <span className="size-1.5 rounded-full bg-muted-foreground/40" />
                )}
              </span>
              {label}
            </li>
          ))}
        </ol>
      )}

      {state.phase === "error" && (
        <div className="flex flex-col items-start gap-3 rounded-xs bg-bad/10 p-4 text-sm text-bad sm:flex-row sm:items-center sm:justify-between">
          <p>{state.message}</p>
          <button
            type="button"
            onClick={search}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-secondary px-3 py-2 text-foreground hover:bg-track"
          >
            <RotateCcw className="size-4" aria-hidden />
            Reintentar
          </button>
        </div>
      )}

      {state.phase === "done" && (
        <div className="flex flex-col gap-4">
          <p className="text-sm text-muted-foreground">
            {state.candidates} empresas verificadas evaluadas · {scored.length}{" "}
            {scored.length === 1 ? "equipo propuesto" : "equipos propuestos"}
            {state.viaFallback && " · sugerencia automática (la IA no respondió)"}
          </p>
          <div className="grid gap-4 lg:grid-cols-3">
            {scored.map(({ p, score }, i) => (
              <ProposalCard key={p.companyIds.join(",")} tenderId={tender.id} proposal={p} score={score} best={i === 0} index={i} requiredLocalBps={tender.requiredLocalBps} />
            ))}
          </div>
        </div>
      )}
    </Panel>
  );
}

function ProposalCard({
  tenderId,
  proposal: p,
  score,
  best,
  index,
  requiredLocalBps,
}: {
  tenderId: string;
  proposal: MatchProposalView;
  score: ReturnType<typeof matchScore>;
  best: boolean;
  index: number;
  requiredLocalBps: number;
}) {
  const href = `/sala?licitacion=${tenderId}&socios=${p.companyIds.join(",")}&bps=${p.suggestedBps.join(",")}`;
  const localOk = p.localShareBps >= requiredLocalBps;

  return (
    <article
      className={cn(
        "reveal flex flex-col gap-4 rounded-xs border bg-background/50 p-4",
        best ? "border-gold/50" : "border-border",
      )}
      style={{ "--i": index + 1 } as React.CSSProperties}
    >
      <header className="flex items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <span className="text-sm font-medium">Equipo {String.fromCharCode(65 + index)}</span>
          <span className="flex flex-wrap gap-1.5">
            {best && <span className="rounded-md bg-gold/15 px-1.5 py-0.5 text-[11px] font-medium text-gold">Mejor opción</span>}
            <span className="rounded-md bg-secondary px-1.5 py-0.5 text-[11px] text-muted-foreground">
              {p.source === "ai" ? "Propuesto por IA" : "Sugerencia automática"}
            </span>
          </span>
        </div>
        <div className="text-right">
          <div className="text-3xl leading-none font-light tracking-tight">
            <CountUp value={score.total} suffix="%" delay={150 + index * 120} duration={900} />
          </div>
          <div className="mt-1 text-[10px] tracking-[0.08em] text-muted-foreground uppercase">compatible</div>
        </div>
      </header>

      <div className="flex h-2 gap-0.5" role="img" aria-label={p.companies.map((c) => `${c.legalName} ${bpsToPct(c.shareBps)}`).join(", ")}>
        {p.companies.map((c, i) => (
          <div
            key={c.companyId}
            className="h-full first:rounded-l-full last:rounded-r-full"
            style={{ flexGrow: c.shareBps, flexBasis: 0, background: memberColor(i) }}
          />
        ))}
      </div>

      <ul className="flex flex-col gap-2 text-sm">
        {p.companies.map((c, i) => (
          <li key={c.companyId} className="flex items-center gap-2">
            <span className="size-2 shrink-0 rounded-full" style={{ background: memberColor(i) }} aria-hidden />
            <span className="min-w-0 flex-1">
              <span className="block truncate">{c.legalName}</span>
              <span className="block truncate text-xs text-muted-foreground">
                {c.rubro}
                {c.isLocalJujuy && <span className="text-gold"> · local</span>}
              </span>
            </span>
            <span className="text-muted-foreground">{bpsToPct(c.shareBps)}</span>
          </li>
        ))}
      </ul>

      <p className={cn("flex items-center gap-1.5 text-sm", localOk ? "text-foreground" : "text-bad")}>
        {localOk ? <Check className="size-4 shrink-0" aria-hidden /> : <X className="size-4 shrink-0" aria-hidden />}
        Cupo local {bpsToPct(p.localShareBps)}
        <span className="text-muted-foreground">· mínimo {bpsToPct(requiredLocalBps)}</span>
      </p>

      <ul className="flex flex-col gap-1 text-xs">
        {p.checklist.map((c) => (
          <li key={c.key} className={cn("flex items-start gap-1.5", c.covered ? "text-muted-foreground" : "text-bad")}>
            {c.covered ? <Check className="mt-px size-3.5 shrink-0" aria-hidden /> : <X className="mt-px size-3.5 shrink-0" aria-hidden />}
            {c.requirement}
          </li>
        ))}
      </ul>

      <p className="text-sm text-muted-foreground italic">“{p.rationale}”</p>

      <details className="group text-xs text-muted-foreground">
        <summary className="inline-flex cursor-pointer list-none items-center gap-1 hover:text-foreground">
          <Info className="size-3.5" aria-hidden />
          Cómo se calcula el {score.total}%
        </summary>
        <dl className="mt-2 flex flex-col gap-1">
          {score.parts.map((part) => (
            <div key={part.label} className="flex justify-between gap-3">
              <dt>{part.label}</dt>
              <dd className="text-foreground">
                {part.points}/{part.max}
              </dd>
            </div>
          ))}
        </dl>
      </details>

      <Link
        href={href}
        className={cn(
          "mt-auto inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-medium transition-[filter] hover:brightness-110 active:brightness-95",
          best ? "bg-action text-primary-foreground" : "bg-secondary text-foreground",
        )}
      >
        Armar esta UTE
        <ArrowRight className="size-4" aria-hidden />
      </Link>
    </article>
  );
}
