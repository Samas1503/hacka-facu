"use client";

import { useEffect, useRef } from "react";
import { barLabels } from "../_lib/anchors";
import {
  CERTIFICATE_QR,
  COMPANY_BY_ID,
  DEMO_UTE,
  DOC_SHORT_LABEL,
  PASSPORT_DEMO,
  formatBps,
  formatNumber,
  shortHash,
} from "../_lib/data";
import {
  CUES,
  clamp01,
  easeOut,
  ramp,
  signState,
  subscribeTimeline,
} from "../_lib/timeline";

const SHORT_NAME: Record<string, string> = {
  "campamentos-los-cobres": "Campamentos Los Cobres",
  "catering-altiplano": "Catering Altiplano",
  "hys-ambato": "HyS Ambato",
  "transportes-puna": "Transportes Puna",
  "electro-andina": "Electro Andina",
};

const focus = COMPANY_BY_ID[PASSPORT_DEMO.companyId];
const members = DEMO_UTE.members;
const missing = COMPANY_BY_ID[DEMO_UTE.negativeCase.companyId];

function text(el: Element | null | undefined, value: string) {
  if (el && el.textContent !== value) el.textContent = value;
}
function flag(el: Element | null | undefined, name: string, on: boolean) {
  if (!el) return;
  if (on) {
    if (!el.hasAttribute(name)) el.setAttribute(name, "");
  } else if (el.hasAttribute(name)) el.removeAttribute(name);
}

/**
 * Lecturas de la escena: paneles planos con datos en mono que acompañan cada paso.
 * Se actualizan a mano desde la línea de tiempo (sin estado de React por frame).
 */
export function Hud() {
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const q = <T extends Element = HTMLElement>(sel: string) =>
      el.querySelector<T>(sel);
    const qa = <T extends Element = HTMLElement>(sel: string) =>
      Array.from(el.querySelectorAll<T>(sel));
    const panels = qa("[data-panel]");
    const docs = qa("[data-doc]");
    const sigs = qa("[data-sig]");
    const rows = qa("[data-payrow]");
    const rail = document.querySelector<HTMLElement>("[data-rail]");
    const heroFades = Array.from(document.querySelectorAll<HTMLElement>("[data-hero-fade]"));
    const stepTexts = Array.from(
      document.querySelectorAll<HTMLElement>("[data-step-text]"),
    );
    const refs = {
      state: q("[data-state]"),
      hash: q("[data-hash]"),
      socios: q("[data-socios]"),
      local: q("[data-local]"),
      fill: q("[data-fill]"),
      contract: q("[data-contract]"),
      escrow: q("[data-escrow]"),
      signCount: q("[data-signcount]"),
      status: q("[data-status]"),
      cert: q("[data-cert]"),
      paid: q("[data-paid]"),
      settled: q("[data-settled]"),
    };

    return subscribeTimeline((tl) => {
      const s = tl.s;

      // Cada panel vive mientras su paso está en pantalla.
      panels.forEach((p, i) => {
        const a = i + 1;
        const o =
          ramp(s, a + 0.02, a + 0.08) * (1 - ramp(s, a + 0.8, a + 0.86));
        p.style.opacity = o.toFixed(3);
        p.style.visibility = o <= 0 ? "hidden" : "visible";
      });
      // El texto de cada paso se desvanece al soltarse, antes de cruzar la escena.
      stepTexts.forEach((t, i) => {
        t.style.opacity = (
          ramp(s, i + 0.9, i + 0.98) *
          (1 - ramp(s, i + 1.8, i + 1.88))
        ).toFixed(3);
      });
      // El titular se va antes de cruzarse con los cubos.
      const heroO = (1 - ramp(tl.raw, 0.03, 0.3)).toFixed(3);
      heroFades.forEach((h) => {
        h.style.opacity = heroO;
      });
      if (rail)
        rail.style.opacity = (
          ramp(s, 0.55, 0.9) *
          (1 - ramp(s, 5.3, 5.4))
        ).toFixed(3);

      // 01 · Pasaporte
      const dp = ramp(s, CUES.docs[0], CUES.docs[1]);
      docs.forEach((d, i) =>
        flag(d, "data-on", dp >= (i + 1) / docs.length - 0.001),
      );
      const ok = s >= CUES.verified;
      text(refs.state, ok ? "Verificada" : "En verificación");
      flag(refs.state, "data-ok", ok);
      text(
        refs.hash,
        ok
          ? `sha256 ${shortHash(PASSPORT_DEMO.attestationHash)}`
          : "sha256 pendiente",
      );

      // 02 · Sala de armado
      let docked = 0;
      members.forEach((_, i) => {
        if (s >= CUES.dockStart + i * CUES.dockGap + CUES.dockDur * 0.9)
          docked = i + 1;
      });
      const bps = docked ? members[docked - 1].localBpsAfter : 0;
      text(refs.socios, `${docked} de ${DEMO_UTE.maxMembers} máx.`);
      text(refs.local, formatBps(bps));
      flag(refs.local, "data-ok", bps >= DEMO_UTE.requiredLocalBps);
      flag(refs.fill, "data-ok", bps >= DEMO_UTE.requiredLocalBps);
      if (refs.fill)
        refs.fill.style.transform = `scaleX(${(bps / 10000).toFixed(3)})`;
      const written = s >= CUES.contract;
      text(
        refs.contract,
        written ? "Art. 1464 · redactado" : "Art. 1464 · en redacción",
      );
      flag(refs.contract, "data-on", written);

      // 03 · Firma y escrow
      const sg = signState(s);
      sigs.forEach((d, i) => flag(d, "data-on", sg.signed[i]));
      const held = members.reduce(
        (sum, m, i) => sum + (sg.signed[i] ? m.escrowUsdc : 0),
        0,
      );
      text(refs.escrow, `${formatNumber(held)} USDC`);
      text(refs.signCount, `${sg.count} de ${members.length}`);
      text(
        refs.status,
        sg.phase === "sealed"
          ? "UTE sellada · 5 de 5 firmas"
          : sg.phase === "missing"
            ? `Falta la firma de ${SHORT_NAME[missing.id]}`
            : sg.phase === "refunded"
              ? "Reembolso automático · 0 USDC retenidos"
              : "Esperando firmas",
      );
      flag(refs.status, "data-ok", sg.phase === "sealed");
      flag(refs.cert, "data-on", sg.phase === "sealed");

      // 04 · Liquidación
      const paid = clamp01(
        easeOut(ramp(s, CUES.payOut[0] + 0.1, CUES.settled)),
      );
      rows.forEach((r, i) => {
        text(
          r.querySelector("[data-amount]"),
          formatNumber(members[i].payoutUsdc * paid),
        );
        flag(r, "data-on", paid > 0);
      });
      text(
        refs.paid,
        `${formatNumber(DEMO_UTE.paymentUsdc * ramp(s, CUES.payIn[0], CUES.payIn[1]))} USDC`,
      );
      const done = s >= CUES.settled;
      text(refs.settled, done ? "Liquidado en 0,4 s" : "Esperando el pago");
      flag(refs.settled, "data-ok", done);
    });
  }, []);

  return (
    <>
      <div className="lp-rail" data-rail aria-hidden="true" />
      <div className="lp-hud" ref={root} aria-hidden="true">
        <div className="lp-panel" data-panel="1">
          <div className="lp-row">
            <span>{focus.name}</span>
            <span>{focus.localidad}</span>
          </div>
          <div className="lp-docs">
            {PASSPORT_DEMO.docs.map((d) => (
              <span key={d} data-doc>
                {DOC_SHORT_LABEL[d]}
              </span>
            ))}
          </div>
          <div className="lp-row">
            <span data-state className="lp-v">
              En verificación
            </span>
            <span data-hash>sha256 pendiente</span>
          </div>
        </div>

        <div className="lp-panel" data-panel="2">
          <div className="lp-row">
            <span>Licitación</span>
            <span className="lp-v">Campamento · litio Cauchari</span>
          </div>
          <div className="lp-gauge">
            <div className="lp-row lp-row--plain">
              <span>Integración local</span>
              <span data-local className="lp-v lp-num">
                0 %
              </span>
            </div>
            <div className="lp-track">
              <i data-fill />
              <b />
            </div>
            <div className="lp-row lp-row--plain lp-min">
              <span>mínimo 30 % · Dec. 290</span>
            </div>
          </div>
          <div className="lp-row">
            <span>
              Socios{" "}
              <span data-socios className="lp-v">
                0 de 8 máx.
              </span>
            </span>
            <span data-contract className="lp-contract">
              Art. 1464 · en redacción
            </span>
          </div>
        </div>

        <div className="lp-panel" data-panel="3">
          <div className="lp-row">
            <span>Fondo común en custodia</span>
            <span data-escrow className="lp-v lp-num">
              0 USDC
            </span>
          </div>
          <div className="lp-row">
            <span>Firmas</span>
            <span className="lp-sigs">
              {members.map((m) => (
                <i key={m.companyId} data-sig />
              ))}
              <span data-signcount className="lp-v lp-num">
                0 de 5
              </span>
            </span>
          </div>
          <div className="lp-row lp-row--status">
            <span data-status className="lp-v">
              Esperando firmas
            </span>
            <span data-cert className="lp-cert">
              <span>{DEMO_UTE.certificate.code}</span>
              <svg
                viewBox="0 0 21 21"
                shapeRendering="crispEdges"
                width="44"
                height="44"
              >
                {CERTIFICATE_QR.flatMap((row, r) =>
                  row.map((on, c) =>
                    on ? (
                      <rect
                        key={`${r}-${c}`}
                        x={c}
                        y={r}
                        width="1"
                        height="1"
                      />
                    ) : null,
                  ),
                )}
              </svg>
            </span>
          </div>
        </div>

        <div className="lp-panel" data-panel="4">
          <div className="lp-row">
            <span>{DEMO_UTE.paymentLabel}</span>
            <span data-paid className="lp-v lp-num">
              0 USDC
            </span>
          </div>
          <div className="lp-pay">
            {members.map((m) => (
              <div
                key={m.companyId}
                className="lp-row lp-row--plain"
                data-payrow
              >
                <span>{SHORT_NAME[m.companyId]}</span>
                <span className="lp-num">{m.sharePct} %</span>
                <span data-amount className="lp-v lp-num">
                  0
                </span>
              </div>
            ))}
          </div>
          <div className="lp-row">
            <span data-settled className="lp-v">
              Esperando el pago
            </span>
            <span>USDC</span>
          </div>
        </div>

        {members.map((m, i) => (
          <div
            key={m.companyId}
            className="lp-barlabel"
            ref={(node) => {
              barLabels[i] = node;
            }}
          >
            <span>{m.sharePct} %</span>
          </div>
        ))}
      </div>
    </>
  );
}
