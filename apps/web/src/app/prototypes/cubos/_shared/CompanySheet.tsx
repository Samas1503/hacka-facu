"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { ArrowUpRight, Check, Clock, Hourglass, MapPin, Users, X } from "lucide-react";
import "./company-sheet.css";
import { selectCompany, useActiveCompany } from "./company-store";
import { RubroIcon } from "./icons";
import {
  DEMO_UTE,
  HERO,
  STATUS_META,
  shortHash,
  type CompanyStatus,
  type DocState,
} from "./landing-data";

export {
  clearCompany,
  getCompanySheetState,
  hoverCompany,
  selectCompany,
  subscribeCompanySheet,
  toggleCompany,
  useActiveCompany,
  useCompanySheetState,
  useHoveredCompanyId,
  useSelectedCompanyId,
  type CompanySelectionOptions,
  type CompanySheetState,
} from "./company-store";

const UI_LOCAL = "Suma al cupo local";

const DOC_STATE_LABEL: Record<DocState, string> = {
  ok: "Vigente",
  pending: "Pendiente",
  expired: "Vencido",
};

/** Badge de estado KYB, reutilizable fuera de la ficha (tarjetas, leyendas). */
export function StatusBadge({ status }: { status: CompanyStatus }) {
  const meta = STATUS_META[status];
  return (
    <span className="cubos-badge" data-tone={meta.tone} data-status={status}>
      <StatusGlyph status={status} />
      {meta.label}
    </span>
  );
}

function StatusGlyph({ status }: { status: CompanyStatus }) {
  const tone = STATUS_META[status].tone;
  if (tone === "ok") return <Check size={13} strokeWidth={3} aria-hidden="true" />;
  if (tone === "pending") return <Clock size={13} strokeWidth={2.4} aria-hidden="true" />;
  if (tone === "danger") return <Hourglass size={12} strokeWidth={2.4} aria-hidden="true" />;
  // UNCLAIMED: cuadradito hueco, como el cubo wireframe.
  return (
    <span
      aria-hidden="true"
      style={{ width: 9, height: 9, borderRadius: 2.5, boxShadow: "0 0 0 1.5px currentColor inset" }}
    />
  );
}

/**
 * La ficha. El harness ya la monta una vez dentro de `.cubos-root`: las variantes NO la renderizan,
 * solo llaman `selectCompany(id)` / `hoverCompany(id)`.
 *
 * - Hover → vista previa compacta, sin puntero ni foco.
 * - Click → ficha fijada: diálogo no modal, foco al botón de cerrar, Esc cierra y devuelve el foco.
 */
export function CompanySheet() {
  const active = useActiveCompany();
  const closeRef = useRef<HTMLButtonElement>(null);
  const restoreRef = useRef<HTMLElement | null>(null);
  const pinned = active?.pinned ?? false;

  useEffect(() => {
    if (!pinned) return;
    restoreRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    closeRef.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        selectCompany(null);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      const el = restoreRef.current;
      if (el && el.isConnected && el !== document.body) el.focus({ preventScroll: true });
    };
  }, [pinned]);

  if (!active) return null;

  const { company, options } = active;
  const status = options?.status ?? company.status;
  const meta = STATUS_META[status];
  const overridden = status !== company.status;
  // Si la escena "verificó" el cubo, la ficha lo acompaña: todos los documentos vigentes.
  const docs =
    overridden && status === "VERIFIED"
      ? company.docs.map((d) => ({ ...d, state: "ok" as DocState }))
      : company.docs;
  const hash =
    status === "UNCLAIMED" || status === "PENDING_VERIFICATION"
      ? null
      : (company.attestationHash ?? options?.attestationHash ?? null);
  const okDocs = docs.filter((d) => d.state === "ok").length;
  const member = DEMO_UTE.members.find((m) => m.companyId === company.id);
  const titleId = "cubos-sheet-title";

  const header = (
    <div className="cubos-sheet-header">
      <div className="cubos-sheet-icon" data-tone={meta.tone} data-local={company.isLocal ? "" : undefined}>
        <RubroIcon icon={company.icon} size={22} strokeWidth={2} />
      </div>
      <div className="cubos-sheet-heading">
        <h2 id={titleId} className="cubos-sheet-title">
          {company.name}
        </h2>
        <p className="cubos-sheet-rubro">{company.rubroLabel}</p>
      </div>
      {pinned && (
        <button
          ref={closeRef}
          type="button"
          className="cubos-sheet-close"
          aria-label="Cerrar ficha"
          onClick={() => selectCompany(null)}
        >
          <X size={18} aria-hidden="true" />
        </button>
      )}
    </div>
  );

  const meta_ = (
    <div className="cubos-sheet-meta">
      <span className="cubos-sheet-place">
        <MapPin size={14} aria-hidden="true" />
        {company.localidad}, {company.provincia}
      </span>
      {company.isLocal && <span className="cubos-sheet-local">{UI_LOCAL}</span>}
    </div>
  );

  if (!pinned) {
    return (
      <aside className="cubos-sheet" data-mode="peek" aria-hidden="true">
        <div className="cubos-sheet-scroll">
          {header}
          {meta_}
          <StatusBadge status={status} />
          <p className="cubos-sheet-hint">Hacé clic en el cubo para ver la ficha completa.</p>
        </div>
      </aside>
    );
  }

  return (
    <aside
      className="cubos-sheet"
      data-mode="pinned"
      role="dialog"
      aria-modal="false"
      aria-labelledby={titleId}
    >
      <div className="cubos-sheet-scroll">
        {header}
        {meta_}

        <div className="cubos-sheet-status">
          <StatusBadge status={status} />
          <p>{meta.description}</p>
        </div>

        {member && (
          <div className="cubos-sheet-ute">
            <Users size={16} aria-hidden="true" />
            <span>
              Integra la {DEMO_UTE.name} con el <strong>{member.sharePct}&nbsp;%</strong>
            </span>
          </div>
        )}

        <section aria-label="Documentos del legajo">
          <h3 className="cubos-sheet-section-head">
            <span>Documentos</span>
            <span>
              {okDocs} de {docs.length} vigentes
            </span>
          </h3>
          <ul className="cubos-sheet-docs">
            {docs.map((doc) => (
              <li key={doc.type} data-state={doc.state}>
                <span className="cubos-sheet-doc-mark" aria-hidden="true">
                  {doc.state === "ok" && <Check size={12} strokeWidth={3.2} />}
                  {doc.state === "pending" && <Clock size={11} strokeWidth={2.4} />}
                  {doc.state === "expired" && <Hourglass size={11} strokeWidth={2.4} />}
                </span>
                <span className="cubos-sheet-doc-label">{doc.label}</span>
                <span className="cubos-sheet-doc-state">{DOC_STATE_LABEL[doc.state]}</span>
              </li>
            ))}
          </ul>
        </section>

        <dl className="cubos-sheet-facts">
          <dt>Atestación SHA-256</dt>
          {hash ? (
            <dd data-tone={meta.tone === "ok" ? "ok" : undefined} title={hash}>
              {shortHash(hash)}
            </dd>
          ) : (
            <dd data-empty="">Todavía no tiene</dd>
          )}
          <dt>CUIT</dt>
          <dd>{company.cuit}</dd>
        </dl>

        {status === "UNCLAIMED" && (
          <Link className="cubos-sheet-link" href={HERO.primaryCta.href}>
            ¿Es tu empresa? Reclamá tu Pasaporte
            <ArrowUpRight size={15} aria-hidden="true" />
          </Link>
        )}
      </div>
    </aside>
  );
}
