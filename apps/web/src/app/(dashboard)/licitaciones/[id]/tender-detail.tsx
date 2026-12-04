"use client";

import {
  ArrowLeft,
  ArrowRight,
  Building2,
  CalendarClock,
  FileSearch,
  Handshake,
  Landmark,
  Link2,
  Truck,
  Wrench,
} from "lucide-react";
import Link from "next/link";
import { Panel } from "@/components/brand/panel";
import { useDaysLeft, useMounted } from "@/hooks/use-now";
import { bpsToPct, formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import { apiFetch } from "@/lib/api-client";
import { useApiQuery } from "@/lib/use-api-query";
import { GetTenderResponse, type TenderDetail as ApiTenderDetail } from "@consorcios/shared/api/tenders";
import { useRole } from "@/components/layout/role-context";
import type { DemoTender } from "@consorcios/shared/mocks/sala";
import { PartnerMatches } from "./partner-matches";

/** La API anida los requisitos; el detalle visual los espera planos. */
function apiToDemoTender(t: ApiTenderDetail): DemoTender {
  return {
    id: t.id,
    title: t.title,
    miningCompany: t.miningCompany,
    deadline: t.deadline ?? t.requirements.deadline ?? t.createdAt,
    requiredLocalBps: t.requiredLocalBps,
    minFleet: t.requirements.minFleet,
    requiredCertifications: t.requirements.requiredCertifications,
    requiredExperienceYears: t.requirements.requiredExperienceYears,
    requiredServices: t.requirements.requiredServices,
    bidGuaranteePct: t.requirements.bidGuaranteePct ?? 0,
    estimatedAmountUsd: t.estimatedAmountUsd ?? t.requirements.estimatedAmountUsd ?? 0,
    sourceUrl: t.sourceUrl,
    createdAt: t.createdAt,
  };
}

const fmtDate = (iso: string) =>
  new Date(iso).toLocaleDateString("es-AR", {
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

function ReqRow({
  label,
  value,
}: {
  label: string;
  value: React.ReactNode;
}) {
  return (
    <div className="flex items-baseline justify-between gap-4 border-b border-border py-2.5 last:border-0">
      <dt className="shrink-0 text-sm text-muted-foreground">{label}</dt>
      <dd className="text-right text-sm font-medium">{value}</dd>
    </div>
  );
}

export function TenderDetailClient({ id }: { id: string }) {
  useMounted();
  const { session } = useRole();
  // Pliego real de la API (requisitos extraídos por IA o fallback determinístico).
  const q = useApiQuery(`tender:${id}:${session.authVersion}`, () =>
    apiFetch(`/api/tenders/${id}`, GetTenderResponse).then(apiToDemoTender),
  );
  const tender = q.data;
  const days = useDaysLeft(tender?.deadline ?? "");

  if (q.loading) {
    return (
      <div className="mx-auto flex max-w-6xl flex-col gap-4">
        <div className="glass h-36 animate-pulse rounded-xs" />
        <div className="glass h-72 animate-pulse rounded-xs" />
      </div>
    );
  }

  if (!tender) {
    return (
      <div className="mx-auto flex max-w-3xl flex-col items-center gap-4 py-16 text-center">
        <FileSearch className="size-8 text-muted-foreground" aria-hidden />
        <div className="flex flex-col gap-1">
          <h1 className="text-xl font-medium">Pliego no encontrado</h1>
          <p className="text-sm text-muted-foreground">
            Este pliego no está en la demo. Volvé a la lista y cargalo con la
            URL o el PDF.
          </p>
        </div>
        <Link
          href="/licitaciones"
          className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-[filter] hover:brightness-110"
        >
          <ArrowLeft className="size-4" aria-hidden />
          Volver a licitaciones
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-4">
      <section
        className="glass reveal flex flex-col gap-5 rounded-xs p-5 md:p-6"
        style={{ "--i": 0 } as React.CSSProperties}
      >
        <Link
          href="/licitaciones"
          className="inline-flex w-fit items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft className="size-4" aria-hidden />
          Licitaciones
        </Link>
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="flex max-w-2xl flex-col gap-2">
            <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
              <Building2 className="size-4 shrink-0" aria-hidden />
              {tender.miningCompany}
            </p>
            <h1 className="text-[32px] leading-[1.05] font-medium tracking-[-0.03em] text-balance">
              {tender.title}
            </h1>
            <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <CalendarClock className="size-4" aria-hidden />
                Presentación hasta el {fmtDate(tender.deadline)}
                {days !== null && (
                  <span
                    className={cn(
                      "font-medium",
                      days <= 10 ? "text-gold" : "text-foreground",
                    )}
                  >
                    ({days > 0 ? `quedan ${days} días` : "venció"})
                  </span>
                )}
              </span>
              {tender.sourceUrl && (
                <span className="inline-flex items-center gap-1.5 font-mono text-xs">
                  <Link2 className="size-3.5" aria-hidden />
                  {new URL(tender.sourceUrl).hostname}
                </span>
              )}
            </p>
          </div>
          <Link
            href={`/sala?licitacion=${tender.id}`}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-action px-4 py-2.5 text-sm font-medium text-primary-foreground transition-[filter] hover:brightness-110 active:brightness-95"
          >
            <Handshake className="size-4" aria-hidden />
            Armar consorcio
            <ArrowRight className="size-4" aria-hidden />
          </Link>
        </div>
      </section>

      <PartnerMatches tender={tender} />

      <div className="grid gap-4 lg:grid-cols-5">
        <Panel
          title="Requisitos del pliego"
          aside="extraídos por IA"
          className="reveal lg:col-span-3"
        >
          <dl className="flex flex-col">
            <ReqRow
              label="Cupo local exigido (Dec. 290/24)"
              value={
                <span className="text-gold">
                  {bpsToPct(tender.requiredLocalBps)} de participación local
                </span>
              }
            />
            <ReqRow
              label="Flota mínima"
              value={
                <span className="inline-flex items-center gap-3">
                  <span className="inline-flex items-center gap-1.5">
                    <Truck className="size-4 text-muted-foreground" aria-hidden />
                    {tender.minFleet.trucks} camiones
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Wrench className="size-4 text-muted-foreground" aria-hidden />
                    {tender.minFleet.machines} máquinas
                  </span>
                </span>
              }
            />
            <ReqRow
              label="Certificaciones"
              value={tender.requiredCertifications.join(" · ") || "—"}
            />
            <ReqRow
              label="Experiencia mínima"
              value={`${tender.requiredExperienceYears} años`}
            />
            <ReqRow
              label="Servicios requeridos"
              value={
                <span className="max-w-md">
                  {tender.requiredServices.join(" · ") || "—"}
                </span>
              }
            />
            <ReqRow
              label="Garantía de oferta"
              value={`${tender.bidGuaranteePct}% del monto ofertado`}
            />
          </dl>
        </Panel>

        <Panel title="Montos" aside="estimación del pliego" className="reveal lg:col-span-2">
          <dl className="flex flex-col">
            <ReqRow
              label="Monto estimado"
              value={`USD ${formatNumber(tender.estimatedAmountUsd)}`}
            />
            <ReqRow
              label="Garantía sugerida"
              value={`USD ${formatNumber(
                (tender.estimatedAmountUsd * tender.bidGuaranteePct) / 100,
              )}`}
            />
          </dl>
          <p className="mt-4 flex items-start gap-2 rounded-xs bg-background/60 p-3 text-xs text-muted-foreground">
            <Landmark className="mt-0.5 size-4 shrink-0 text-gold" aria-hidden />
            El Fondo Común del consorcio suele cubrir la garantía de oferta y
            los primeros gastos de movilización.
          </p>
        </Panel>
      </div>
    </div>
  );
}
