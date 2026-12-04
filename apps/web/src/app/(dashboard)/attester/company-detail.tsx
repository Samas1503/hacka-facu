"use client";

import {
  BadgeCheck,
  CircleAlert,
  CircleCheck,
  CircleDashed,
  FileDown,
  FileText,
  LoaderCircle,
} from "lucide-react";
import { useEffect, useState } from "react";
import { HashChip } from "@/components/brand/hash-chip";
import { Panel } from "@/components/brand/panel";
import { StatusBadge } from "@/components/brand/status-badge";
import { apiFetch, apiErrorMessage } from "@/lib/api-client";
import { useApiQuery } from "@/lib/use-api-query";
import { cn } from "@/lib/utils";
import {
  ApproveCompanyResponse,
  RejectCompanyResponse,
} from "@consorcios/shared/api/attester";
import { GetCompanyResponse } from "@consorcios/shared/api/companies";
import type { DocumentMeta } from "@consorcios/shared/api/documents";
import { isValidCuit } from "@consorcios/shared/cuit";
import {
  DOC_TYPE_LABEL,
  daysUntil,
  docVigency,
  fmtDate,
  type QueueEntry,
} from "./attester-data";

const VIGENCY = { ok: "var(--ok)", soon: "var(--gold)", expired: "var(--bad)" };

const TX_STEPS = [
  { id: "preparing", label: "Preparando la attestation" },
  { id: "signing", label: "Firmando con la keypair del attester" },
  { id: "confirming", label: "Confirmando en Devnet" },
] as const;

type TxPhase = "idle" | (typeof TX_STEPS)[number]["id"] | "done";

export type ApprovalResult = {
  companyId: string;
  legalName: string;
  attestationPda: string;
  rootHash: string;
  expiresAt: string;
  txSignature: string;
};

/**
 * Visor del PDF real: lo baja descifrado de GET /api/documents/:id/download
 * (sesión del attester) y lo muestra inline con un blob URL.
 */
function PdfPreview({ doc }: { doc: DocumentMeta }) {
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const vigency = docVigency(doc);

  useEffect(() => {
    let cancelled = false;
    let url: string | null = null;
    fetch(`/api/documents/${doc.id}/download`, { credentials: "include" })
      .then(async (res) => {
        if (!res.ok) throw new Error(`No se pudo descargar el PDF (${res.status})`);
        return res.blob();
      })
      .then((blob) => {
        if (cancelled) return;
        url = URL.createObjectURL(blob);
        setObjectUrl(url);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : String(err));
      });
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [doc.id]);

  const stamp =
    vigency === "expired"
      ? { text: "VENCIDO", className: "text-bad" }
      : { text: "VIGENTE", className: "text-ok" };

  return (
    <div className="flex flex-col overflow-hidden rounded-xs border border-border bg-background/60">
      <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-2.5">
        <div className="flex min-w-0 items-center gap-2">
          <FileText className="size-4 shrink-0 text-muted-foreground" aria-hidden />
          <span className="truncate text-sm font-medium">
            {DOC_TYPE_LABEL[doc.docType]}
          </span>
        </div>
        <span className="shrink-0 font-mono text-[11px] text-muted-foreground">
          PDF · {Math.round(doc.sizeBytes / 1024)} KB
        </span>
      </div>
      <div className="relative min-h-64">
        {objectUrl ? (
          <iframe
            src={objectUrl}
            title={`PDF de ${DOC_TYPE_LABEL[doc.docType]}`}
            className="h-72 w-full bg-cream"
          />
        ) : (
          <div className="flex h-72 flex-col items-center justify-center gap-2 text-muted-foreground">
            {error ? (
              <>
                <CircleAlert className="size-5 text-bad" aria-hidden />
                <p className="max-w-56 text-center text-xs text-bad">{error}</p>
              </>
            ) : (
              <>
                <LoaderCircle className="size-5 motion-safe:animate-spin" aria-hidden />
                <p className="text-xs">Descargando y descifrando el PDF…</p>
              </>
            )}
          </div>
        )}
        <span
          className={cn(
            "absolute top-4 right-4 -rotate-12 rounded border-2 border-current bg-background/80 px-2 py-0.5 text-[10px] font-bold tracking-[0.18em]",
            stamp.className,
          )}
        >
          {stamp.text}
        </span>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border px-4 py-2.5">
        <HashChip value={doc.fileSha256} label="SHA-256" />
        {objectUrl && (
          <a
            href={objectUrl}
            download={`${doc.docType.toLowerCase()}-${doc.id}.pdf`}
            className="inline-flex items-center gap-1 text-[11px] text-action underline-offset-4 hover:underline"
          >
            <FileDown className="size-3" aria-hidden />
            Descargar PDF
          </a>
        )}
      </div>
    </div>
  );
}

export function CompanyDetail({
  company,
  onApproved,
  onRejected,
}: {
  company: QueueEntry;
  onApproved: (r: ApprovalResult) => void;
  onRejected: (company: QueueEntry, reason: string) => void;
}) {
  const [docId, setDocId] = useState(company.documents[0]?.id);
  const [phase, setPhase] = useState<TxPhase>("idle");
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // El CUIT completo solo lo ve el attester: habilita el chequeo de dígito verificador.
  const detail = useApiQuery(`company-detail:${company.id}`, () =>
    apiFetch(`/api/companies/${company.id}`, GetCompanyResponse),
  );

  // Mientras el POST está en vuelo el backend prepara, firma y confirma la tx;
  // los pasos avanzan solos para reflejar ese pipeline (approve tarda varios segundos en Devnet).
  useEffect(() => {
    if (phase === "idle" || phase === "done") return;
    const order: TxPhase[] = ["preparing", "signing", "confirming"];
    const idx = order.indexOf(phase);
    if (idx === -1 || idx === order.length - 1) return;
    const t = window.setTimeout(() => setPhase(order[idx + 1]), 1400);
    return () => window.clearTimeout(t);
  }, [phase]);

  const afip = company.documents.find(
    (d) => d.docType === "AFIP_LIBRE_DEUDA" && d.review !== "REJECTED",
  );
  const art = company.documents.find(
    (d) => d.docType === "ART" && d.review !== "REJECTED",
  );
  const reg290 = company.documents.find(
    (d) => d.docType === "REG_290" && d.review !== "REJECTED",
  );

  const vigenteNote = (d?: DocumentMeta) =>
    d
      ? daysUntil(d.expiresAt) < 0
        ? `venció ${fmtDate(d.expiresAt)}`
        : `vence ${fmtDate(d.expiresAt)}`
      : "sin documento";

  const cuit = detail.data?.cuit;
  const checks = [
    {
      label: "CUIT válido",
      ok: cuit ? isValidCuit(cuit) : false,
      note: detail.loading ? "verificando…" : company.cuitMasked,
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

  const approve = async () => {
    setActionError(null);
    setPhase("preparing");
    try {
      const res = await apiFetch(
        `/api/attester/companies/${company.id}/approve`,
        ApproveCompanyResponse,
        { method: "POST", body: {} },
      );
      setPhase("done");
      onApproved({
        companyId: res.companyId,
        legalName: company.legalName,
        attestationPda: res.attestationPda,
        rootHash: res.rootHash,
        expiresAt: res.expiresAt,
        txSignature: res.txSignature,
      });
    } catch (err) {
      setPhase("idle");
      setActionError(apiErrorMessage(err));
    }
  };

  const reject = async (trimmed: string) => {
    setBusy(true);
    setActionError(null);
    try {
      await apiFetch(
        `/api/attester/companies/${company.id}/reject`,
        RejectCompanyResponse,
        { method: "POST", body: { reason: trimmed } },
      );
      onRejected(company, trimmed);
    } catch (err) {
      setActionError(apiErrorMessage(err));
      setBusy(false);
    }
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
                        {d.review === "REJECTED" && (
                          <span className="ml-1.5 text-[10px] font-medium text-bad">
                            rechazado
                          </span>
                        )}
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
            {company.documents.length === 0 && (
              <li className="rounded-lg bg-background/60 p-3.5 text-sm text-muted-foreground">
                La empresa todavía no subió documentos.
              </li>
            )}
          </ul>
          {docShown && <PdfPreview key={docShown.id} doc={docShown} />}
        </div>

        <div className="flex flex-col gap-2">
          <h4 className="text-xs font-medium tracking-[0.08em] text-muted-foreground uppercase">
            Checklist de verificación
          </h4>
          <ul className="divide-y divide-border rounded-xs border border-border">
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
          {company.missingRequired.length > 0 && (
            <p className="text-xs text-bad">
              Según la API faltan obligatorios:{" "}
              {company.missingRequired.map((t) => DOC_TYPE_LABEL[t]).join(", ")}.
            </p>
          )}
        </div>

        {actionError && (
          <p role="alert" className="rounded-lg bg-bad/10 px-3 py-2 text-xs text-bad">
            {actionError}
          </p>
        )}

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
                className="flex flex-col gap-2 rounded-xs bg-background/60 p-3.5"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (reason.trim() && !busy) void reject(reason.trim());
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
                    disabled={!reason.trim() || busy}
                    className="rounded-lg bg-bad/15 px-4 py-2 text-sm font-medium text-bad transition-colors hover:bg-bad/25 disabled:opacity-40"
                  >
                    {busy ? "Rechazando…" : "Confirmar rechazo"}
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
