"use client";

import { BadgeCheck, CircleCheck, ShieldCheck } from "lucide-react";
import { useState } from "react";
import { HashChip } from "@/components/brand/hash-chip";
import { OnchainLink } from "@/components/brand/onchain-link";
import { Panel } from "@/components/brand/panel";
import { StatusBadge } from "@/components/brand/status-badge";
import { VizCard } from "@/components/brand/viz-card";
import { useRole } from "@/components/layout/role-context";
import { CountUp } from "@/components/motion/count-up";
import { apiFetch, apiErrorMessage } from "@/lib/api-client";
import { useApiQuery } from "@/lib/use-api-query";
import { cn } from "@/lib/utils";
import { AttesterQueueResponse, RevokeCompanyResponse } from "@consorcios/shared/api/attester";
import { GetCompanyResponse, ListCompaniesResponse } from "@consorcios/shared/api/companies";
// Los runs de reconciliación quedan mock: no hay endpoint que los exponga (P1).
import { reconRuns } from "@consorcios/shared/mocks/attester";
import {
  DOC_TYPE_LABEL,
  companyDetailToVerifiedEntry,
  daysUntil,
  docVigency,
  fmtDate,
  queueItemToEntry,
  type QueueEntry,
  type VerifiedEntry,
} from "./attester-data";
import { CompanyDetail, type ApprovalResult } from "./company-detail";

const VIGENCY = { ok: "var(--ok)", soon: "var(--gold)", expired: "var(--bad)" };

const SEVERITY = {
  critical: "bg-bad/15 text-bad",
  high: "bg-bad/15 text-bad",
  medium: "bg-gold/12 text-gold",
} as const;

const SEVERITY_LABEL = { critical: "crítica", high: "alta", medium: "media" };

/** Todo lo que vence en los próximos 30 días, más lo que ya venció. */
function expiringItems(pending: QueueEntry[], verified: VerifiedEntry[]) {
  const docs = pending.flatMap((c) =>
    c.documents.map((d) => ({
      label: `${DOC_TYPE_LABEL[d.docType]} · ${c.legalName}`,
      days: daysUntil(d.expiresAt),
    })),
  );
  const attest = verified
    .filter((v) => v.status === "VERIFIED" && v.expiresAt)
    .map((v) => ({
      label: `Attestation · ${v.legalName}`,
      days: daysUntil(v.expiresAt!),
    }));
  return [...docs, ...attest]
    .filter((x) => x.days <= 30)
    .sort((a, b) => a.days - b.days);
}

export function AttesterPanel() {
  const { role, setRoleId, session } = useRole();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [approved, setApproved] = useState<ApprovalResult | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [revokingId, setRevokingId] = useState<string | null>(null);
  const [revokeReason, setRevokeReason] = useState("");
  const [revokeBusy, setRevokeBusy] = useState(false);
  const [revokeError, setRevokeError] = useState<string | null>(null);

  // Cola del attester + empresas con attestation (VERIFIED/REVOKED/EXPIRED).
  // Las segundas salen del directorio y se completan con su detalle (rootHash y attestation).
  const q = useApiQuery(`attester-panel:${session.authVersion}`, async () => {
    const [queue, companies] = await Promise.all([
      apiFetch("/api/attester/queue", AttesterQueueResponse),
      apiFetch("/api/companies?limit=100", ListCompaniesResponse),
    ]);
    const reviewed = companies.items.filter(
      (c) => c.status === "VERIFIED" || c.status === "REVOKED" || c.status === "EXPIRED",
    );
    const details = await Promise.all(
      reviewed.map((c) => apiFetch(`/api/companies/${c.id}`, GetCompanyResponse)),
    );
    return {
      pending: queue.items.map(queueItemToEntry),
      verified: details
        .map(companyDetailToVerifiedEntry)
        .filter((v) => v.attestationPda !== null),
    };
  });

  if (role.kind !== "attester") {
    return (
      <div className="mx-auto grid max-w-6xl place-items-center py-16">
        <section className="glass reveal flex max-w-md flex-col items-center gap-4 rounded-xs p-8 text-center">
          <span className="grid size-12 place-items-center rounded-full bg-gold/12 text-gold">
            <ShieldCheck className="size-6" aria-hidden />
          </span>
          <h1 className="text-xl font-medium tracking-tight text-balance">
            Solo la plataforma puede verificar empresas
          </h1>
          <p className="text-sm text-muted-foreground">
            Esta es la cola del verificador: acá se revisan los documentos de las
            PyMEs y se emiten las attestations on-chain. Cambiá de rol para
            mirarla.
          </p>
          <button
            type="button"
            onClick={() => setRoleId("attester")}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-action px-4 py-2.5 text-sm font-medium text-primary-foreground transition-[filter] hover:brightness-110 active:brightness-95"
          >
            Ver como la plataforma
          </button>
        </section>
      </div>
    );
  }

  if (session.status === "signing-in" || q.loading) {
    return (
      <div className="mx-auto flex max-w-6xl flex-col gap-4">
        <div className="glass h-28 animate-pulse rounded-xs" />
        <div className="grid gap-4 md:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="glass h-52 animate-pulse rounded-xs" />
          ))}
        </div>
        <div className="glass h-72 animate-pulse rounded-xs" />
      </div>
    );
  }

  if (q.error || !q.data) {
    return (
      <div className="mx-auto flex max-w-3xl flex-col items-center gap-4 py-16 text-center">
        <p className="text-sm text-bad">{q.error?.message ?? "No se pudo cargar la cola"}</p>
        <button
          type="button"
          onClick={q.refetch}
          className="rounded-lg bg-secondary px-4 py-2 text-sm font-medium hover:bg-track"
        >
          Reintentar
        </button>
      </div>
    );
  }

  const pending = q.data.pending;
  const verified = q.data.verified;
  const selected = pending.find((c) => c.id === selectedId) ?? pending[0] ?? null;
  const oldestDays = Math.max(...pending.map((c) => c.submittedDaysAgo), 0);
  const expiring = expiringItems(pending, verified);
  const overdue = expiring.filter((x) => x.days < 0);
  const activeVerified = verified.filter((v) => v.status === "VERIFIED");

  const handleApproved = (r: ApprovalResult) => {
    setApproved(r);
    setNotice(null);
    q.refetch();
  };
  const handleRejected = (company: QueueEntry, reason: string) => {
    setSelectedId(pending.find((c) => c.id !== company.id)?.id ?? "");
    setNotice(`${company.legalName} quedó rechazada: “${reason}”. Se le avisó a la empresa.`);
    q.refetch();
  };
  const handleRevoke = async (v: VerifiedEntry) => {
    if (!revokeReason.trim() || revokeBusy) return;
    setRevokeBusy(true);
    setRevokeError(null);
    try {
      await apiFetch(`/api/attester/companies/${v.id}/revoke`, RevokeCompanyResponse, {
        method: "POST",
        body: { reason: revokeReason.trim() },
      });
      setRevokingId(null);
      setRevokeReason("");
      setNotice(`Attestation de ${v.legalName} revocada en cadena.`);
      q.refetch();
    } catch (err) {
      setRevokeError(apiErrorMessage(err));
    } finally {
      setRevokeBusy(false);
    }
  };
  const closeApproved = () => {
    setApproved(null);
    setNotice(`${approved?.legalName} quedó verificada. Ya puede figurar en el directorio y armar UTEs.`);
    q.refetch();
  };

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-4">
      <section className="glass reveal flex flex-col gap-1.5 rounded-xs p-5 md:p-6">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-[32px] leading-[1.05] font-medium tracking-[-0.03em] text-balance">
            Verificación de empresas
          </h1>
          <StatusBadge status="PENDING" />
        </div>
        <p className="max-w-2xl text-sm text-muted-foreground">
          La attestation on-chain es el pasaporte de cada PyME. Revisá los
          documentos, validá el checklist y emitila solo si está todo vigente:
          es lo único que habilita a una empresa a entrar en una UTE.
        </p>
      </section>

      <div className="grid gap-4 md:grid-cols-3">
        <VizCard
          title="En revisión"
          subtitle="cola del verificador"
          index={1}
          stats={[
            { label: "Empresas", value: <CountUp value={pending.length} /> },
            { label: "Más antigua", value: `${oldestDays}d` },
          ]}
        >
          <ul className="flex flex-col gap-2.5">
            {pending.map((c) => (
              <li key={c.id} className="flex items-center gap-2.5 text-xs">
                <span className="w-28 shrink-0 truncate text-muted-foreground">
                  {c.legalName}
                </span>
                <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-track">
                  <span
                    className={cn(
                      "block h-full rounded-full",
                      c.submittedDaysAgo === oldestDays
                        ? "bg-gold"
                        : "bg-foreground/50",
                    )}
                    style={{
                      width: `${Math.max((c.submittedDaysAgo / Math.max(oldestDays, 1)) * 100, 8)}%`,
                    }}
                  />
                </span>
                <span className="w-7 shrink-0 text-right text-foreground">
                  {c.submittedDaysAgo}d
                </span>
              </li>
            ))}
            {pending.length === 0 && (
              <li className="text-xs text-muted-foreground">
                Cola vacía: no hay empresas esperando revisión.
              </li>
            )}
          </ul>
        </VizCard>

        <VizCard
          title="Verificadas"
          subtitle="attestations activas"
          index={2}
          stats={[
            {
              label: "Attestations",
              value: <CountUp value={activeVerified.length} />,
            },
            {
              label: "Revocadas",
              value: <CountUp value={verified.length - activeVerified.length} />,
            },
          ]}
        >
          <ul className="flex flex-col gap-2">
            {activeVerified.slice(0, 3).map((v) => (
              <li key={v.id} className="flex items-center gap-2 text-xs">
                <BadgeCheck className="size-3.5 shrink-0 text-ok" aria-hidden />
                <span className="truncate text-muted-foreground">
                  {v.legalName}
                </span>
                <span className="ml-auto shrink-0 text-foreground">
                  {v.expiresAt ? `hasta ${fmtDate(v.expiresAt)}` : "—"}
                </span>
              </li>
            ))}
            {activeVerified.length === 0 && (
              <li className="text-xs text-muted-foreground">
                Todavía no emitiste ninguna attestation.
              </li>
            )}
          </ul>
        </VizCard>

        <VizCard
          title="Vencen en 30 días"
          subtitle="documentos y attestations"
          delta={
            overdue.length
              ? `${overdue.length} vencido${overdue.length === 1 ? "" : "s"}`
              : undefined
          }
          index={3}
          stats={[
            {
              label: "Por vencer",
              value: <CountUp value={expiring.length - overdue.length} />,
            },
            { label: "Vencidos", value: <CountUp value={overdue.length} /> },
          ]}
        >
          <ul className="flex flex-col gap-2">
            {expiring.slice(0, 4).map((x) => (
              <li key={x.label} className="flex items-center gap-2 text-xs">
                <span
                  className="size-2 shrink-0 rounded-full"
                  style={{ background: x.days < 0 ? "var(--bad)" : "var(--gold)" }}
                  aria-hidden
                />
                <span className="truncate text-muted-foreground">{x.label}</span>
                <span className="ml-auto shrink-0 text-foreground">
                  {x.days < 0 ? `hace ${-x.days}d` : `${x.days}d`}
                </span>
              </li>
            ))}
            {expiring.length === 0 && (
              <li className="text-xs text-muted-foreground">
                Nada vence en el próximo mes.
              </li>
            )}
          </ul>
        </VizCard>
      </div>

      {notice && (
        <p
          role="status"
          className="glass reveal flex items-center gap-2.5 rounded-xs px-4 py-3 text-sm text-muted-foreground"
        >
          <CircleCheck className="size-4 shrink-0 text-ok" aria-hidden />
          {notice}
        </p>
      )}

      <div className="grid items-start gap-4 lg:grid-cols-5">
        <div className="reveal lg:col-span-2" style={{ "--i": 4 } as React.CSSProperties}>
        <Panel
          title="Cola de revisión"
          aside="de la más antigua a la más nueva"
        >
          <ul className="flex flex-col gap-2">
            {pending.map((c) => {
              const active = c.id === selected?.id;
              return (
                <li key={c.id}>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedId(c.id);
                      setApproved(null);
                      setNotice(null);
                    }}
                    aria-current={active ? "true" : undefined}
                    className={cn(
                      "flex w-full flex-col gap-1.5 rounded-xs border p-3.5 text-left transition-colors",
                      active
                        ? "border-gold/40 bg-secondary/60"
                        : "border-transparent bg-background/60 hover:bg-secondary/40",
                    )}
                  >
                    <span className="flex items-baseline justify-between gap-3">
                      <span className="truncate text-sm font-medium">
                        {c.legalName}
                      </span>
                      <span className="shrink-0 font-mono text-[11px] text-muted-foreground">
                        {c.cuitMasked}
                      </span>
                    </span>
                    <span className="flex items-center justify-between gap-3 text-xs text-muted-foreground">
                      <span className="truncate">
                        {c.rubro}
                        {c.isLocalJujuy && (
                          <span className="text-gold"> · local Jujuy</span>
                        )}
                      </span>
                      <span
                        className={cn(
                          "shrink-0",
                          c.submittedDaysAgo === oldestDays && "text-gold",
                        )}
                      >
                        hace {c.submittedDaysAgo}d
                      </span>
                    </span>
                    <span className="flex items-center justify-between gap-3 pt-0.5">
                      <span className="flex items-center gap-1">
                        {c.documents.map((d) => (
                          <span
                            key={d.id}
                            className="size-1.5 rounded-full"
                            style={{ background: VIGENCY[docVigency(d)] }}
                            title={`${DOC_TYPE_LABEL[d.docType]} — vence ${fmtDate(d.expiresAt)}`}
                          />
                        ))}
                        <span className="ml-1 text-[11px] text-muted-foreground">
                          {c.documents.length} docs
                        </span>
                      </span>
                      {active && (
                        <span className="text-[11px] font-medium text-gold">
                          revisando
                        </span>
                      )}
                    </span>
                  </button>
                </li>
              );
            })}
            {pending.length === 0 && (
              <li className="rounded-xs bg-background/60 p-4 text-sm text-muted-foreground">
                Cola vacía. Cuando una PyME termine su onboarding va a aparecer
                acá, de la más antigua a la más nueva.
              </li>
            )}
          </ul>
        </Panel>
        </div>

        <div className="reveal lg:col-span-3" style={{ "--i": 5 } as React.CSSProperties}>
          {approved ? (
            <Panel title="Attestation emitida">
              <div className="flex flex-col gap-4">
                <div className="flex flex-wrap items-center gap-3">
                  <h3 className="text-lg font-medium tracking-tight">
                    {approved.legalName}
                  </h3>
                  <StatusBadge status="VERIFIED" />
                </div>
                <div className="flex flex-col gap-3 rounded-xs border border-ok/25 bg-ok/8 p-4">
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
                    <HashChip value={approved.rootHash} label="root_hash" />
                    <OnchainLink value={approved.attestationPda}>
                      Attestation en Solscan
                    </OnchainLink>
                    <OnchainLink kind="tx" value={approved.txSignature}>
                      Tx de emisión
                    </OnchainLink>
                  </div>
                  <p className="text-sm text-muted-foreground">
                    Attestation activa hasta el {fmtDate(approved.expiresAt)}. La
                    empresa ya figura como verificada en el directorio.
                  </p>
                </div>
                <div>
                  <button
                    type="button"
                    onClick={closeApproved}
                    className="rounded-lg bg-secondary px-4 py-2.5 text-sm font-medium transition-colors hover:bg-track"
                  >
                    Volver a la cola
                  </button>
                </div>
              </div>
            </Panel>
          ) : selected ? (
            <CompanyDetail
              key={selected.id}
              company={selected}
              onApproved={handleApproved}
              onRejected={handleRejected}
            />
          ) : (
            <Panel title="Empresa en revisión">
              <p className="text-sm text-muted-foreground">
                No quedan empresas por revisar.
              </p>
            </Panel>
          )}
        </div>
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-5">
        <div className="reveal lg:col-span-3" style={{ "--i": 6 } as React.CSSProperties}>
        <Panel
          title="Verificadas"
          aside={`${activeVerified.length} attestations activas`}
        >
          <ul className="divide-y divide-border">
            {verified.map((v) => {
              const exp = v.expiresAt ? daysUntil(v.expiresAt) : 0;
              const revoking = revokingId === v.id;
              return (
                <li key={v.id} className="flex flex-col gap-3 py-3 first:pt-0 last:pb-0">
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="truncate text-sm font-medium">
                          {v.legalName}
                        </span>
                        <StatusBadge status={v.status} />
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {v.rubro} · <span className="font-mono">{v.cuitMasked}</span>
                        {v.isLocalJujuy && <span className="text-gold"> · local</span>}
                      </div>
                    </div>
                    <div className="flex items-center gap-3 text-xs text-muted-foreground">
                      {v.rootHash && <HashChip value={v.rootHash} label="root" />}
                      {v.attestationPda && (
                        <OnchainLink value={v.attestationPda} />
                      )}
                      <span
                        className={cn(
                          "shrink-0",
                          exp < 0 ? "text-bad" : exp <= 30 ? "text-gold" : "",
                        )}
                      >
                        {v.expiresAt
                          ? `${exp < 0 ? "venció" : "hasta"} ${fmtDate(v.expiresAt)}`
                          : "—"}
                      </span>
                      {v.status === "VERIFIED" && !revoking && (
                        <button
                          type="button"
                          onClick={() => {
                            setRevokingId(v.id);
                            setRevokeReason("");
                            setRevokeError(null);
                          }}
                          className="rounded-md px-2 py-1 text-xs font-medium text-bad transition-colors hover:bg-bad/10"
                        >
                          Revocar
                        </button>
                      )}
                    </div>
                  </div>
                  {revoking && (
                    <form
                      className="flex flex-col gap-2 rounded-xs bg-background/60 p-3 sm:flex-row sm:items-center"
                      onSubmit={(e) => {
                        e.preventDefault();
                        void handleRevoke(v);
                      }}
                    >
                      <label className="sr-only" htmlFor={`revoke-${v.id}`}>
                        Motivo de la revocación
                      </label>
                      <input
                        id={`revoke-${v.id}`}
                        value={revokeReason}
                        onChange={(e) => setRevokeReason(e.target.value)}
                        placeholder="Motivo de la revocación (obligatorio)"
                        className="min-w-0 flex-1 rounded-lg border border-input bg-card px-3 py-2 text-sm outline-none placeholder:text-muted-foreground/60"
                      />
                      <div className="flex gap-2">
                        <button
                          type="submit"
                          disabled={!revokeReason.trim() || revokeBusy}
                          className="rounded-lg bg-bad/15 px-3 py-2 text-sm font-medium text-bad transition-colors hover:bg-bad/25 disabled:opacity-40"
                        >
                          {revokeBusy ? "Revocando…" : "Confirmar revocación"}
                        </button>
                        <button
                          type="button"
                          onClick={() => setRevokingId(null)}
                          className="rounded-lg px-3 py-2 text-sm text-muted-foreground transition-colors hover:bg-secondary"
                        >
                          Cancelar
                        </button>
                      </div>
                      {revokeError && (
                        <p role="alert" className="w-full text-xs text-bad sm:basis-full">
                          {revokeError}
                        </p>
                      )}
                    </form>
                  )}
                </li>
              );
            })}
            {verified.length === 0 && (
              <li className="py-2 text-sm text-muted-foreground">
                Todavía no hay attestations emitidas.
              </li>
            )}
          </ul>
        </Panel>
        </div>

        <div className="reveal lg:col-span-2" style={{ "--i": 7 } as React.CSSProperties}>
        <Panel
          title="Reconciliaciones"
          aside="BD ↔ cadena"
        >
          <ul className="flex flex-col gap-3">
            {reconRuns.map((run) => (
              <li
                key={run.id}
                className="flex flex-col gap-2.5 rounded-xs bg-background/60 p-3.5"
              >
                <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                  <span className="text-xs text-muted-foreground">
                    Chequeo completo · {run.when} · {run.checked} controles
                  </span>
                  {run.items.length === 0 ? (
                    <span className="text-xs font-medium text-ok">
                      0 discrepancias
                    </span>
                  ) : (
                    <span className="text-xs font-medium text-bad">
                      {run.items.length} discrepancias
                    </span>
                  )}
                </div>
                {run.items.length > 0 && (
                  <ul className="flex flex-col gap-2">
                    {run.items.map((item) => (
                      <li
                        key={item.check}
                        className={cn(
                          "flex flex-col gap-1.5 rounded-lg border-l-2 py-2 pl-3",
                          item.severity === "critical"
                            ? "border-bad"
                            : "border-gold/60",
                        )}
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-[11px] text-foreground">
                            {item.check}
                          </span>
                          <span className="text-[11px] text-muted-foreground">
                            {item.entity}
                          </span>
                          <span
                            className={cn(
                              "ml-auto rounded-md px-1.5 py-0.5 text-[10px] font-medium",
                              SEVERITY[item.severity],
                            )}
                          >
                            {SEVERITY_LABEL[item.severity]}
                          </span>
                        </div>
                        <p className="text-xs text-muted-foreground">
                          {item.hint}
                        </p>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[11px] text-muted-foreground">
                          <span>
                            BD <span className="text-foreground">{item.db}…</span>
                          </span>
                          <span aria-hidden>→</span>
                          <span>
                            cadena{" "}
                            <span className="text-foreground">{item.chain}…</span>
                          </span>
                          {item.action === "autofix" && (
                            <span className="font-sans text-ok">
                              corregido en la BD
                            </span>
                          )}
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            ))}
          </ul>
          <p className="mt-3 text-[11px] text-muted-foreground">
            Corre la reconciliación diaria del cron (`GET /api/cron/reconcile`).
            La cadena es la fuente de verdad.
          </p>
        </Panel>
        </div>
      </div>
    </div>
  );
}
