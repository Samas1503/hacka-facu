"use client";

import { X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { selectCompany, useActiveCompany } from "../_lib/company-store";
import { STATUS_META, shortHash, type Company, type CompanyStatus, type DocState } from "../_lib/data";

const DOC_STATE_LABEL: Record<DocState, string> = { ok: "vigente", pending: "pendiente", expired: "vencido" };

interface Shown {
  company: Company;
  status: CompanyStatus;
  hash: string | null;
}

/**
 * Ficha de la PyME. Hover: una etiqueta mínima que sigue al puntero. Click: panel fijo
 * (lateral en escritorio, hoja inferior en mobile). Plana, con datos en mono.
 */
export function Ficha() {
  const active = useActiveCompany();
  const pinned = active?.pinned ? active : null;
  const hovered = active && !active.pinned ? active.company : null;
  const tip = useRef<HTMLDivElement>(null);
  const closeBtn = useRef<HTMLButtonElement>(null);

  const next: Shown | null = pinned
    ? {
        company: pinned.company,
        status: pinned.options?.status ?? pinned.company.status,
        hash: pinned.options?.attestationHash ?? pinned.company.attestationHash,
      }
    : null;
  // Se conserva la última ficha para que el panel no se vacíe mientras sale.
  const [shown, setShown] = useState<Shown | null>(null);
  if (next && (next.company !== shown?.company || next.status !== shown.status)) setShown(next);

  const open = pinned !== null;

  useEffect(() => {
    if (!open) return;
    closeBtn.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") selectCompany(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      if (tip.current) tip.current.style.transform = `translate3d(${e.clientX + 14}px, ${e.clientY + 16}px, 0)`;
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => window.removeEventListener("pointermove", onMove);
  }, []);

  const docsOk = shown?.status === "VERIFIED";

  return (
    <>
      <div className="lp-tip" ref={tip} data-on={hovered ? "" : undefined} aria-hidden="true">
        {hovered ? (
          <>
            <span>{hovered.name}</span>
            <span>
              {hovered.rubroLabel} · {STATUS_META[hovered.status].label}
            </span>
          </>
        ) : null}
      </div>

      <aside
        className="lp-ficha"
        role="dialog"
        aria-label={shown ? `Ficha de ${shown.company.name}` : "Ficha de la PyME"}
        data-open={open ? "" : undefined}
        inert={!open}
      >
        {shown ? (
          <>
            <header>
              <span>{shown.company.rubroLabel}</span>
              <button type="button" ref={closeBtn} onClick={() => selectCompany(null)} aria-label="Cerrar ficha">
                <X size={16} strokeWidth={1.75} aria-hidden="true" />
              </button>
            </header>
            <h3>{shown.company.name}</h3>
            <p className="lp-ficha-status" data-tone={STATUS_META[shown.status].tone}>
              <i />
              {STATUS_META[shown.status].label}
            </p>
            <p className="lp-ficha-desc">{STATUS_META[shown.status].description}</p>
            <dl>
              <div>
                <dt>Localidad</dt>
                <dd>
                  {shown.company.localidad}, {shown.company.provincia}
                </dd>
              </div>
              <div>
                <dt>CUIT</dt>
                <dd>{shown.company.cuit}</dd>
              </div>
              <div>
                <dt>Cupo local</dt>
                <dd data-local={shown.company.isLocal ? "" : undefined}>
                  {shown.company.isLocal ? "Suma (Jujuy)" : "No suma"}
                </dd>
              </div>
              <div>
                <dt>Atestación</dt>
                <dd>{shown.hash ? `sha256 ${shortHash(shown.hash)}` : "sin emitir"}</dd>
              </div>
            </dl>
            <h4>Documentos</h4>
            <ul>
              {shown.company.docs.map((d) => {
                const state: DocState = docsOk ? "ok" : d.state;
                return (
                  <li key={d.type} data-state={state}>
                    <span>{d.label}</span>
                    <span>{DOC_STATE_LABEL[state]}</span>
                  </li>
                );
              })}
            </ul>
          </>
        ) : null}
      </aside>
    </>
  );
}
