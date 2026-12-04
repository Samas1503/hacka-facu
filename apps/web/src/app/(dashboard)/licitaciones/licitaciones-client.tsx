"use client";

import {
  ArrowUpRight,
  Building2,
  FileUp,
  Landmark,
  Link2,
  Sparkles,
  X,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useDaysLeft } from "@/hooks/use-now";
import { bpsToPct, formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { DemoTender } from "@consorcios/shared/mocks/sala";
import { useRole } from "@/components/layout/role-context";
import { apiFetch, apiErrorMessage } from "@/lib/api-client";
import { useApiQuery } from "@/lib/use-api-query";
import { ListTendersResponse, type TenderSummary, type TenderDetail } from "@consorcios/shared/api/tenders";

const fmtDate = (iso: string) =>
  new Date(iso).toLocaleDateString("es-AR", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

function summaryToCardTender(t: TenderSummary): DemoTender {
  return {
    id: t.id,
    title: t.title,
    miningCompany: t.miningCompany,
    deadline: t.deadline ?? t.createdAt,
    requiredLocalBps: t.requiredLocalBps,
    minFleet: { trucks: 0, machines: 0 },
    requiredCertifications: [],
    requiredExperienceYears: 0,
    requiredServices: [],
    bidGuaranteePct: 0,
    estimatedAmountUsd: t.estimatedAmountUsd ?? 0,
    sourceUrl: null,
    createdAt: t.createdAt,
  };
}

function detailToDraft(t: TenderDetail): DraftRequirements {
  const r = t.requirements;
  return {
    title: r.title || t.title,
    miningCompany: r.miningCompany || t.miningCompany,
    deadline: (r.deadline ?? t.deadline ?? new Date().toISOString()).slice(0, 16),
    requiredLocalPct: String((r.requiredLocalBps ?? t.requiredLocalBps) / 100),
    trucks: String(r.minFleet.trucks),
    machines: String(r.minFleet.machines),
    certifications: r.requiredCertifications.join(", "),
    services: r.requiredServices.join(", "),
    experienceYears: String(r.requiredExperienceYears),
    bidGuaranteePct: String(r.bidGuaranteePct ?? 0),
    estimatedAmountUsd: String(r.estimatedAmountUsd ?? t.estimatedAmountUsd ?? 0),
  };
}

/* --------------------------- Tarjeta de pliego ---------------------------- */

function TenderCard({ tender, index }: { tender: DemoTender; index: number }) {
  const days = useDaysLeft(tender.deadline);
  const urgent = days !== null && days <= 10;

  return (
    <Link
      href={`/licitaciones/${tender.id}`}
      className="glass reveal group relative flex flex-col gap-4 rounded-xs p-5 transition-colors hover:border-input"
      style={{ "--i": index } as React.CSSProperties}
    >
      <div className="flex items-start justify-between gap-3">
        <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <Building2 className="size-3.5 shrink-0" aria-hidden />
          {tender.miningCompany}
        </p>
        <span className="grid size-7 shrink-0 place-items-center rounded-full border border-border text-muted-foreground transition-colors group-hover:bg-secondary group-hover:text-foreground">
          <ArrowUpRight
            className="size-3.5 transition-transform duration-300 ease-out group-hover:rotate-45"
            aria-hidden
          />
        </span>
      </div>
      <h2 className="text-[15px] leading-snug font-medium text-balance">
        {tender.title}
      </h2>
      <dl className="mt-auto grid grid-cols-3 gap-3 border-t border-border pt-4">
        <div className="flex flex-col gap-1">
          <dt className="text-[10px] font-medium tracking-[0.08em] text-muted-foreground uppercase">
            Deadline
          </dt>
          <dd className="text-sm font-medium">
            {fmtDate(tender.deadline)}
            {days !== null && (
              <span
                className={cn(
                  "block text-[11px]",
                  urgent ? "text-gold" : "text-muted-foreground",
                )}
              >
                {days > 0 ? `quedan ${days} días` : "venció"}
              </span>
            )}
          </dd>
        </div>
        <div className="flex flex-col gap-1">
          <dt className="text-[10px] font-medium tracking-[0.08em] text-muted-foreground uppercase">
            Cupo local
          </dt>
          <dd className="text-sm font-medium text-gold">
            {bpsToPct(tender.requiredLocalBps)}
          </dd>
        </div>
        <div className="flex flex-col gap-1">
          <dt className="text-[10px] font-medium tracking-[0.08em] text-muted-foreground uppercase">
            Monto est.
          </dt>
          <dd className="text-sm font-medium">
            USD {formatNumber(tender.estimatedAmountUsd)}
          </dd>
        </div>
      </dl>
    </Link>
  );
}

/* ------------------------- Extracción con IA ------------------------------ */

const AI_STEPS = [
  "Descargando el pliego…",
  "La IA está leyendo el pliego…",
  "Detectando requisitos y garantías…",
  "Armando la ficha editable…",
];

interface DraftRequirements {
  title: string;
  miningCompany: string;
  deadline: string; // datetime-local
  requiredLocalPct: string;
  trucks: string;
  machines: string;
  certifications: string;
  services: string;
  experienceYears: string;
  bidGuaranteePct: string;
  estimatedAmountUsd: string;
}

function Field({
  label,
  className,
  children,
}: {
  label: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <label className={cn("flex flex-col gap-1.5", className)}>
      <span className="text-[10px] font-medium tracking-[0.08em] text-muted-foreground uppercase">
        {label}
      </span>
      {children}
    </label>
  );
}

const inputCls =
  "w-full rounded-lg border border-input bg-background/60 px-3 py-2 text-sm outline-none transition-colors placeholder:text-muted-foreground/60 focus:border-gold/60";

function UploadCard() {
  const [url, setUrl] = useState("");
  const [fileName, setFileName] = useState<string | null>(null);
  const [phase, setPhase] = useState<"idle" | "reading" | "done">("idle");
  const [step, setStep] = useState(0);
  const [draft, setDraft] = useState<DraftRequirements | null>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const fileRef = useRef<HTMLInputElement>(null);
  const [createdId, setCreatedId] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const ready = url.trim().length > 0 || fileName !== null;

  async function analyze() {
    if (!ready || phase === "reading") return;
    setPhase("reading");
    setStep(0);
    timers.current.forEach(clearTimeout);
    timers.current = [];
    AI_STEPS.forEach((_, i) => {
      timers.current.push(setTimeout(() => setStep(i), 650 * i));
    });
    try {
      const file = fileRef.current?.files?.[0];
      const detail = file
        ? await apiFetch("/api/tenders", undefined, {
            method: "POST",
            body: (() => {
              const form = new FormData();
              form.set("file", file);
              return form;
            })(),
          }) as TenderDetail
        : await apiFetch("/api/tenders", undefined, {
            method: "POST",
            body: { url: url.trim() },
          }) as TenderDetail;
      timers.current.forEach(clearTimeout);
      timers.current = [];
      setDraft(detailToDraft(detail));
      setCreatedId(detail.id);
      setPhase("done");
    } catch (err) {
      timers.current.forEach(clearTimeout);
      timers.current = [];
      setPhase("idle");
      setFormError(apiErrorMessage(err));
    }
  }

  function reset() {
    timers.current.forEach(clearTimeout);
    setPhase("idle");
    setDraft(null);
    setUrl("");
    setFileName(null);
    if (fileRef.current) fileRef.current.value = "";
  }

  async function save() {
    if (!draft || !createdId) return;
    setFormError(null);
    try {
      await apiFetch(`/api/tenders/${createdId}`, undefined, {
        method: "PATCH",
        body: {
          title: draft.title.trim() || "Pliego sin título",
          miningCompany: draft.miningCompany.trim() || "Minera sin identificar",
          deadline: draft.deadline ? new Date(draft.deadline).toISOString() : null,
          requiredLocalBps: Math.round(Math.min(100, Math.max(0, Number(draft.requiredLocalPct) || 30)) * 100),
          minFleet: { trucks: Number(draft.trucks) || 0, machines: Number(draft.machines) || 0 },
          requiredCertifications: draft.certifications.split(",").map((s) => s.trim()).filter(Boolean),
          requiredServices: draft.services.split(",").map((s) => s.trim()).filter(Boolean),
          requiredExperienceYears: Number(draft.experienceYears) || 0,
          bidGuaranteePct: Number(draft.bidGuaranteePct) || 0,
          estimatedAmountUsd: Number(draft.estimatedAmountUsd) || 0,
        },
      });
      reset();
      window.dispatchEvent(new Event("tenders:changed"));
    } catch (err) {
      setFormError(apiErrorMessage(err));
    }
  }

  const set = (k: keyof DraftRequirements) => (v: string) =>
    setDraft((d) => (d ? { ...d, [k]: v } : d));

  return (
    <section className="glass reveal flex flex-col gap-5 rounded-xs p-5 md:p-6" style={{ "--i": 0 } as React.CSSProperties}>
      <div className="flex flex-col gap-1">
        <h2 className="text-[15px] font-medium">Cargar pliego</h2>
        <p className="text-sm text-muted-foreground">
          Pegá la URL pública del pliego o subí el PDF. La IA extrae los
          requisitos y podés corregirlos antes de guardar.
        </p>
      </div>

      {phase !== "done" && (
        <div className="flex flex-col gap-3 sm:flex-row">
          <label className="relative flex-1">
            <Link2
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden
            />
            <span className="sr-only">URL del pliego</span>
            <input
              type="url"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://…/pliego-de-condiciones"
              className={cn(inputCls, "pl-9")}
              disabled={phase === "reading"}
            />
          </label>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              disabled={phase === "reading"}
              className="inline-flex items-center gap-2 rounded-lg border border-input bg-background/60 px-3 py-2 text-sm text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground disabled:opacity-50"
            >
              <FileUp className="size-4" aria-hidden />
              {fileName ?? "Subir PDF"}
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="application/pdf"
              className="hidden"
              onChange={(e) => setFileName(e.target.files?.[0]?.name ?? null)}
            />
            <button
              type="button"
              onClick={analyze}
              disabled={!ready || phase === "reading"}
              className="inline-flex items-center gap-2 rounded-lg bg-action px-4 py-2 text-sm font-medium text-primary-foreground transition-[filter] hover:brightness-110 active:brightness-95 disabled:pointer-events-none disabled:opacity-50"
            >
              <Sparkles className="size-4" aria-hidden />
              Analizar con IA
            </button>
          </div>
        </div>
      )}

      {formError && (
        <p role="alert" className="rounded-lg bg-bad/10 px-3 py-2 text-xs text-bad">{formError}</p>
      )}

      {phase === "reading" && (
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
          <p key={step} className="text-sm text-muted-foreground motion-safe:animate-[fadein_300ms_ease-out]">
            {AI_STEPS[step]}
          </p>
        </div>
      )}

      {phase === "done" && draft && (
        <div className="flex flex-col gap-4 motion-safe:animate-[fadein_400ms_ease-out]">
          <p className="flex items-center gap-2 text-sm text-gold">
            <Sparkles className="size-4" aria-hidden />
            Requisitos extraídos — revisalos antes de guardar
          </p>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Field label="Título del pliego" className="sm:col-span-2 lg:col-span-3">
              <input
                className={inputCls}
                value={draft.title}
                onChange={(e) => set("title")(e.target.value)}
              />
            </Field>
            <Field label="Minera">
              <input
                className={inputCls}
                value={draft.miningCompany}
                onChange={(e) => set("miningCompany")(e.target.value)}
              />
            </Field>
            <Field label="Deadline de oferta">
              <input
                type="datetime-local"
                className={inputCls}
                value={draft.deadline}
                onChange={(e) => set("deadline")(e.target.value)}
              />
            </Field>
            <Field label="Cupo local exigido (%)">
              <input
                type="number"
                min={0}
                max={100}
                className={inputCls}
                value={draft.requiredLocalPct}
                onChange={(e) => set("requiredLocalPct")(e.target.value)}
              />
            </Field>
            <Field label="Camiones mínimos">
              <input
                type="number"
                min={0}
                className={inputCls}
                value={draft.trucks}
                onChange={(e) => set("trucks")(e.target.value)}
              />
            </Field>
            <Field label="Máquinas mínimas">
              <input
                type="number"
                min={0}
                className={inputCls}
                value={draft.machines}
                onChange={(e) => set("machines")(e.target.value)}
              />
            </Field>
            <Field label="Certificaciones (separadas por coma)" className="sm:col-span-2">
              <input
                className={inputCls}
                value={draft.certifications}
                onChange={(e) => set("certifications")(e.target.value)}
              />
            </Field>
            <Field label="Servicios (separados por coma)" className="sm:col-span-2">
              <input
                className={inputCls}
                value={draft.services}
                onChange={(e) => set("services")(e.target.value)}
              />
            </Field>
            <Field label="Experiencia mínima (años)">
              <input
                type="number"
                min={0}
                className={inputCls}
                value={draft.experienceYears}
                onChange={(e) => set("experienceYears")(e.target.value)}
              />
            </Field>
            <Field label="Garantía de oferta (%)">
              <input
                type="number"
                min={0}
                step="0.5"
                className={inputCls}
                value={draft.bidGuaranteePct}
                onChange={(e) => set("bidGuaranteePct")(e.target.value)}
              />
            </Field>
            <Field label="Monto estimado (USD)" className="sm:col-span-2 lg:col-span-1">
              <input
                type="number"
                min={0}
                className={inputCls}
                value={draft.estimatedAmountUsd}
                onChange={(e) => set("estimatedAmountUsd")(e.target.value)}
              />
            </Field>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={save}
              className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-[filter] hover:brightness-110 active:brightness-95"
            >
              Guardar pliego
            </button>
            <button
              type="button"
              onClick={reset}
              className="inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
            >
              <X className="size-4" aria-hidden />
              Descartar
            </button>
          </div>
        </div>
      )}
    </section>
  );
}

/* ------------------------------- Página ----------------------------------- */

export function LicitacionesClient() {
  const { session } = useRole();
  const query = useApiQuery(`tenders:${session.authVersion}`, () =>
    apiFetch("/api/tenders", ListTendersResponse),
  );

  if (session.status === "signing-in") {
    return <div className="mx-auto max-w-6xl"><div className="glass h-64 animate-pulse rounded-xs" /></div>;
  }

  if (query.error) {
    return (
      <div className="mx-auto max-w-3xl py-16 text-center">
        <p className="text-sm text-bad">{query.error.message}</p>
        <button type="button" onClick={query.refetch} className="mt-4 rounded-lg bg-secondary px-4 py-2 text-sm">Reintentar</button>
      </div>
    );
  }

  const tenders = (query.data?.items ?? []).map(summaryToCardTender);

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-4">
      <header className="reveal flex flex-col gap-1" style={{ "--i": 0 } as React.CSSProperties}>
        <h1 className="text-[32px] leading-[1.05] font-medium tracking-[-0.03em]">Licitaciones</h1>
        <p className="text-sm text-muted-foreground">
          Pliegos reales de la API. Cargá uno nuevo o entrá a armar tu consorcio.
        </p>
      </header>

      <UploadCard />

      {query.loading ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2].map((i) => <div key={i} className="glass h-52 animate-pulse rounded-xs" />)}
        </div>
      ) : tenders.length === 0 ? (
        <p className="glass rounded-xs p-6 text-sm text-muted-foreground">Todavía no hay pliegos cargados.</p>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {tenders.map((t, i) => (
            <TenderCard key={t.id} tender={t} index={i + 1} />
          ))}
        </div>
      )}

      <p className="reveal flex items-center gap-2 text-xs text-muted-foreground" style={{ "--i": tenders.length + 1 } as React.CSSProperties}>
        <Landmark className="size-3.5 shrink-0" aria-hidden />
        El cupo local mínimo lo fija cada pliego; por defecto es el 30% del Decreto 290/24.
      </p>
    </div>
  );
}
