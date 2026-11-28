"use client";

import {
  BadgeCheck,
  CircleAlert,
  CircleCheck,
  CircleDashed,
  FileText,
  LoaderCircle,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { HashChip } from "@/components/brand/hash-chip";
import { Panel } from "@/components/brand/panel";
import { StatusBadge } from "@/components/brand/status-badge";
import { cn } from "@/lib/utils";
import { isValidCuit } from "@/shared/cuit";
import {
  daysUntil,
  DOC_TYPE_LABEL,
  docVigency,
  fmtDate,
  NEW_ATTESTATION,
  type DocMock,
  type PendingCompany,
  type VerifiedCompany,
} from "@/shared/mocks/attester";

const VIGENCY = { ok: "var(--ok)", soon: "var(--gold)", expired: "var(--bad)" };

const TX_STEPS = [
  { id: "preparing", label: "Preparando la attestation" },
  { id: "signing", label: "Firmando con la keypair del attester" },
  { id: "confirming", label: "Confirmando en Devnet" },
] as const;

type TxPhase = "idle" | (typeof TX_STEPS)[number]["id"] | "done";

/** Visor de PDF simulado: una "página" de papel con el sello de vigencia. */
function PdfPreview({ doc }: { doc: DocMock }) {
  const vigency = docVigency(doc);
  const stamp =
    vigency === "expired"
      ? { text: "VENCIDO", className: "text-bad" }
      : { text: "VIGENTE", className: "text-ok" };
  return (
    <div className="flex flex-col overflow-hidden rounded-xl border border-border bg-background/60">
      <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-2.5">
        <div className="flex min-w-0 items-center gap-2">
          <FileText className="size-4 shrink-0 text-muted-foreground" aria-hidden />
          <span className="truncate text-sm font-medium">
            {DOC_TYPE_LABEL[doc.docType]}
          </span>
        </div>
        <span className="shrink-0 font-mono text-[11px] text-muted-foreground">
          PDF · {doc.sizeKb} KB
        </span>
      </div>
      <div className="relative overflow-hidden px-4 py-6">
        {/* La hoja */}
        <div className="mx-auto w-full max-w-[220px] rounded-[3px] bg-cream p-4 shadow-[0_18px_40px_-18px_rgb(0_0_0/80%)]">
          <div className="mb-3 flex items-center justify-between">
            <div className="h-1.5 w-14 rounded-full bg-primary-foreground/30" />
            <div className="size-5 rounded-full border-2 border-primary-foreground/25" />
          </div>
          <div className="mb-1.5 h-2 w-3/4 rounded-full bg-primary-foreground/45" />
          <div className="mb-3 h-1.5 w-1/2 rounded-full bg-primary-foreground/25" />
          <div className="flex flex-col gap-1.5">
            {[94, 100, 88, 97, 91, 62].map((w, i) => (
              <div
                key={i}
                className="h-1 rounded-full bg-primary-foreground/18"
                style={{ width: `${w}%` }}
              />
            ))}
          </div>
          <div className="mt-4 flex items-end justify-between">
            <div className="flex flex-col gap-1">
              <div className="h-1 w-12 rounded-full bg-primary-foreground/25" />
              <div className="h-1 w-16 rounded-full bg-primary-foreground/35" />
            </div>
            <div className="grid size-8 place-items-center rounded-full border-2 border-primary-foreground/30 text-[6px] font-medium text-primary-foreground/50">
              DEMO
            </div>
          </div>
        </div>
        <span
          className={cn(
            "absolute top-10 right-9 -rotate-12 rounded border-2 border-current px-2 py-0.5 text-[10px] font-bold tracking-[0.18em]",
            stamp.className,
          )}
        >
          {stamp.text}
        </span>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border px-4 py-2.5">
        <HashChip value={doc.sha256} label="SHA-256" />
        {/* TODO(api): el visor real descarga el stream de GET /api/documents/:id/download */}
        <span className="text-[11px] text-muted-foreground">
          Vista previa simulada — el PDF baja vía API
        </span>
      </div>
    </div>
  );
}

export function CompanyDetail({
  company,
  onApproved,
  onRejected,
}: {
  company: PendingCompany;
  onApproved: (v: VerifiedCompany) => void;
  onRejected: (company: PendingCompany, reason: string) => void;
}) {
  const [docId, setDocId] = useState(company.documents[0]?.id);
  const [phase, setPhase] = useState<TxPhase>("idle");
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");
  const timers = useRef<number[]>([]);

  useEffect(
    () => () => timers.current.forEach((t) => window.clearTimeout(t)),
    [],
  );

  const afip = company.documents.find((d) => d.docType === "AFIP_LIBRE_DEUDA");
  const art = company.documents.find((d) => d.docType === "ART");
  const reg290 = company.documents.find((d) => d.docType === "REG_290");

  const vigenteNote = (d?: DocMock) =>
    d
      ? daysUntil(d.expiresAt) < 0
        ? `venció ${fmtDate(d.expiresAt)}`
        : `vence ${fmtDate(d.expiresAt)}`
      : "sin documento";
  const checks = [
    {
      label: "CUIT válido",
      ok: isValidCuit(company.cuit),
      note: company.cuitMasked,
    },
    {
      label: "Libre deuda vigente",
      ok: !!afip && daysUntil(afip.expiresAt) >= 0,
      note: vigenteNote(afip),
    },
    {
      label: "ART vigente",
      ok: !!art && daysUntil(art.expiresAt) >= 0,
      note: vigenteNote(art),
    },
    {
      label: "Reg. 290 si es local",
      ok: !company.isLocalJujuy || (!!reg290 && daysUntil(reg290.expiresAt) >= 0),
      note: company.isLocalJujuy ? vigenteNote(reg290) : "no aplica",
      na: !company.isLocalJujuy,
    },
  ];
  const missing = checks.filter((c) => !c.ok);
  const docShown = company.documents.find((d) => d.id === docId);

  const approve = () => {
    // TODO(api|chain): POST /api/attester/companies/:id/approve — el backend
    // calcula el root_hash, firma attest_company y confirma en Devnet.
    setPhase("preparing");
    timers.current.push(window.setTimeout(() => setPhase("signing"), 450));
    timers.current.push(window.setTimeout(() => setPhase("confirming"), 1000));
    timers.current.push(
      window.setTimeout(() => {
        setPhase("done");
        onApproved({
          id: company.id,
          legalName: company.legalName,
          cuitMasked: company.cuitMasked,
          rubro: company.rubro,
          isLocalJujuy: company.isLocalJujuy,
          status: "VERIFIED",
          attestationPda: NEW_ATTESTATION.pda,
          rootHash: NEW_ATTESTATION.rootHash,
          expiresAt: "2027-11-28",
          verifiedDaysAgo: 0,
        });
      }, 1600),
    );
  };

  return (
    <Panel
      title="Empresa en revisión"
      aside={<StatusBadge status="PENDING_VERIFICATION" />}
    >
      <div className="flex flex-col gap-5">
        <header className="flex flex-col gap-1">
          <h3 className="text-lg font-medium tracking-tight text-balance">
            {company.legalName}
          </h3>
          <p className="text-sm text-muted-foreground">
            {company.rubro}
            {company.isLocalJujuy && <span className="text-gold"> · local Jujuy</span>}
            {" · "}
            <span className="font-mono">{company.cuitMasked}</span>
            {" · en la cola hace "}
            {company.submittedDaysAgo} días
          </p>
        </header>

        <div className="grid items-start gap-4 sm:grid-cols-2">
          <ul className="flex flex-col gap-1.5">
            {company.documents.map((d) => {
              const vigency = docVigency(d);
              const days = daysUntil(d.expiresAt);
              const shown = d.id === docShown?.id;
              return (
                <li key={d.id}>
                  <button
                    type="button"
                    onClick={() => setDocId(d.id)}
                    aria-current={shown ? "true" : undefined}
                    className={cn(
                      "flex w-full items-center gap-2.5 rounded-lg border px-3 py-2.5 text-left transition-colors",
                      shown
                        ? "border-gold/40 bg-secondary/60"
                        : "border-transparent hover:bg-secondary/40",
                    )}
                  >
                    <span
                      className="size-2 shrink-0 rounded-full"
                      style={{ background: VIGENCY[vigency] }}
                      title={
                        vigency === "expired"
                          ? `venció hace ${-days} días`
                          : `vence en ${days} días`
                      }
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm">
                        {DOC_TYPE_LABEL[d.docType]}
                      </span>
                      <span className="block text-[11px] text-muted-foreground">
                        emitido {fmtDate(d.issuedAt)} ·{" "}
                        {days < 0 ? (
                          <span className="text-bad">venció {fmtDate(d.expiresAt)}</span>
                        ) : days <= 30 ? (
                          <span className="text-gold">vence {fmtDate(d.expiresAt)}</span>
                        ) : (
                          <>vence {fmtDate(d.expiresAt)}</>
                        )}
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          {docShown && <PdfPreview doc={docShown} />}
        </div>

        <div className="flex flex-col gap-2">
          <h4 className="text-xs font-medium tracking-[0.08em] text-muted-foreground uppercase">
            Checklist de verificación
          </h4>
          <ul className="divide-y divide-border rounded-xl border border-border">
            {checks.map((c) => (
              <li
                key={c.label}
                className="flex items-center gap-2.5 px-3.5 py-2.5"
              >
                {c.ok ? (
                  <CircleCheck
                    className={cn(
                      "size-4 shrink-0",
                      c.na ? "text-muted-foreground" : "text-ok",
                    )}
                    aria-hidden
                  />
                ) : (
                  <CircleAlert className="size-4 shrink-0 text-bad" aria-hidden />
                )}
                <span className="text-sm">{c.label}</span>
                <span className="ml-auto text-xs text-muted-foreground">
                  {c.note}
                </span>
              </li>
            ))}
          </ul>
        </div>

        {phase === "idle" && (
          <div className="flex flex-col gap-3 border-t border-border pt-4">
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={approve}
                disabled={missing.length > 0}
                title={
                  missing.length
                    ? `Para aprobar falta: ${missing.map((m) => m.label).join(", ")}`
                    : undefined
                }
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-action px-4 py-2.5 text-sm font-medium text-primary-foreground transition-[filter] hover:brightness-110 active:brightness-95 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <BadgeCheck className="size-4" aria-hidden />
                Aprobar y emitir attestation
              </button>
              {!rejecting && (
                <button
                  type="button"
                  onClick={() => setRejecting(true)}
                  className="rounded-lg px-4 py-2.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
                >
                  Rechazar
                </button>
              )}
              {missing.length > 0 && (
                <span className="text-xs text-muted-foreground">
                  Para aprobar falta: {missing.map((m) => m.label.toLowerCase()).join(", ")}.
                </span>
              )}
            </div>
            {rejecting && (
              <form
                className="flex flex-col gap-2 rounded-xl bg-background/60 p-3.5"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (reason.trim()) onRejected(company, reason.trim());
                }}
              >
                <label
                  htmlFor={`reject-${company.id}`}
                  className="text-xs font-medium text-muted-foreground"
                >
                  Motivo del rechazo — la empresa lo recibe para corregir
                </label>
                <textarea
                  id={`reject-${company.id}`}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  rows={2}
                  placeholder="Ej.: la ART está vencida; volvé a subir la póliza vigente"
                  className="w-full resize-none rounded-lg border border-input bg-card px-3 py-2 text-sm outline-none placeholder:text-muted-foreground/60"
                />
                <div className="flex gap-2">
                  <button
                    type="submit"
                    disabled={!reason.trim()}
                    className="rounded-lg bg-bad/15 px-4 py-2 text-sm font-medium text-bad transition-colors hover:bg-bad/25 disabled:opacity-40"
                  >
                    Confirmar rechazo
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setRejecting(false);
                      setReason("");
                    }}
                    className="rounded-lg px-4 py-2 text-sm text-muted-foreground transition-colors hover:bg-secondary"
                  >
                    Cancelar
                  </button>
                </div>
              </form>
            )}
          </div>
        )}

        {phase !== "idle" && phase !== "done" && (
          <ol
            className="flex flex-col gap-2.5 border-t border-border pt-4"
            aria-label="Progreso de la transacción"
          >
            {TX_STEPS.map((s, i) => {
              const current = TX_STEPS.findIndex((x) => x.id === phase);
              const done = i < current;
              const now = i === current;
              return (
                <li key={s.id} className="flex items-center gap-2.5 text-sm" aria-current={now ? "step" : undefined}>
                  {done ? (
                    <CircleCheck className="size-4 shrink-0 text-ok" aria-hidden />
                  ) : now ? (
                    <LoaderCircle
                      className="size-4 shrink-0 text-gold motion-safe:animate-spin"
                      aria-hidden
                    />
                  ) : (
                    <CircleDashed
                      className="size-4 shrink-0 text-muted-foreground/50"
                      aria-hidden
                    />
                  )}
                  <span className={now ? "text-foreground" : "text-muted-foreground"}>
                    {s.label}
                    {now && "…"}
                  </span>
                </li>
              );
            })}
          </ol>
        )}
      </div>
    </Panel>
  );
}
