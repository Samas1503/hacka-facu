"use client";

import {
  BadgeCheck,
  CircleAlert,
  Crown,
  Plus,
  Trash2,
  Wallet,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { bpsToPct, memberColor } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { DemoCompany } from "@consorcios/shared/mocks/sala";

export interface SalaMember {
  company: DemoCompany;
  bps: number;
}

export interface ReservePayee {
  label: string;
  wallet: string;
}

/* ------------------------- Redistribución de bps -------------------------- */

const MIN_BPS = 100; // 1% mínimo por socio

/**
 * Cambia el bps de un socio y redistribuye el resto proporcionalmente entre
 * los demás (la suma siempre queda en 10.000).
 */
export function rebalanceShare(
  members: SalaMember[],
  index: number,
  targetBps: number,
): SalaMember[] {
  const others = members.length - 1;
  if (others < 1) return members;
  const target = Math.round(
    Math.min(Math.max(targetBps, MIN_BPS), 10000 - MIN_BPS * others),
  );
  const rest = 10000 - target;
  const restIdx = members.map((_, i) => i).filter((i) => i !== index);
  const restTotal = restIdx.reduce((a, i) => a + members[i].bps, 0);

  const exact = restIdx.map((i) =>
    restTotal === 0
      ? rest / restIdx.length
      : (members[i].bps * rest) / restTotal,
  );
  const scaled = exact.map((v) => Math.max(MIN_BPS, Math.floor(v)));
  let leftover = rest - scaled.reduce((a, b) => a + b, 0);
  const byFrac = exact
    .map((v, k) => ({ k, f: v - Math.floor(v) }))
    .sort((a, b) => b.f - a.f);
  for (const { k } of byFrac) {
    if (leftover <= 0) break;
    scaled[k] += 1;
    leftover -= 1;
  }
  const desc = [...scaled.keys()].sort((a, b) => scaled[b] - scaled[a]);
  for (const k of desc) {
    if (leftover >= 0) break;
    const take = Math.min(scaled[k] - MIN_BPS, -leftover);
    scaled[k] -= take;
    leftover += take;
  }

  return members.map((m, i) =>
    i === index
      ? { ...m, bps: target }
      : { ...m, bps: scaled[restIdx.indexOf(i)] },
  );
}

/** Escala las participaciones actuales para que sumen `total` (al agregar/quitar socios). */
export function rescaleTo(members: SalaMember[], total: number): SalaMember[] {
  const n = members.length;
  if (n === 0) return members;
  const sum = members.reduce((a, m) => a + m.bps, 0);
  const exact = members.map((m) =>
    sum === 0 ? total / n : (m.bps * total) / sum,
  );
  const scaled = exact.map((v) => Math.max(MIN_BPS, Math.floor(v)));
  let leftover = total - scaled.reduce((a, b) => a + b, 0);
  const byFrac = exact
    .map((v, i) => ({ i, f: v - Math.floor(v) }))
    .sort((a, b) => b.f - a.f);
  for (const { i } of byFrac) {
    if (leftover <= 0) break;
    scaled[i] += 1;
    leftover -= 1;
  }
  const desc = [...scaled.keys()].sort((a, b) => scaled[b] - scaled[a]);
  for (const i of desc) {
    if (leftover >= 0) break;
    const take = Math.min(scaled[i] - MIN_BPS, -leftover);
    scaled[i] -= take;
    leftover += take;
  }
  return members.map((m, i) => ({ ...m, bps: scaled[i] }));
}

/* ------------------------------- UI --------------------------------------- */

const inputCls =
  "rounded-lg border border-input bg-background/60 px-2.5 py-1.5 text-sm outline-none transition-colors focus:border-gold/60";

function Slider({
  valuePct,
  color,
  onChange,
  ariaLabel,
  min = 1,
  max = 97,
}: {
  valuePct: number;
  color: string;
  onChange: (pct: number) => void;
  ariaLabel: string;
  min?: number;
  max?: number;
}) {
  const fill = ((valuePct - min) / (max - min)) * 100;
  return (
    <input
      type="range"
      min={min}
      max={max}
      step={0.5}
      value={valuePct}
      onChange={(e) => onChange(Number(e.target.value))}
      aria-label={ariaLabel}
      className={cn(
        "h-1.5 w-full cursor-pointer appearance-none rounded-full outline-none",
        "[&::-webkit-slider-thumb]:size-4 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-cream [&::-webkit-slider-thumb]:shadow-md [&::-webkit-slider-thumb]:transition-transform [&::-webkit-slider-thumb]:hover:scale-125 [&::-webkit-slider-thumb]:active:scale-110",
        "[&::-moz-range-thumb]:size-4 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-0 [&::-moz-range-thumb]:bg-cream",
        "focus-visible:ring-2 focus-visible:ring-action/60",
      )}
      style={{
        background: `linear-gradient(90deg, ${color} ${fill}%, var(--track) ${fill}%)`,
      }}
    />
  );
}

export function MembersPanel({
  members,
  onSetShare,
  onSetFund,
  onAdd,
  onRemove,
  directory,
  representativeId,
  onSetRepresentative,
  fundTotal,
  onSetFundTotal,
  signDeadline,
  onSetSignDeadline,
  policy,
  onSetPolicy,
  reserveBps,
  onSetReserve,
  payees,
  onSetPayees,
}: {
  members: SalaMember[];
  onSetShare: (index: number, bps: number) => void;
  onSetFund: (index: number, amount: number) => void;
  onAdd: (company: DemoCompany) => void;
  onRemove: (index: number) => void;
  directory: DemoCompany[];
  representativeId: string;
  onSetRepresentative: (companyId: string) => void;
  fundTotal: number;
  onSetFundTotal: (n: number) => void;
  signDeadline: string;
  onSetSignDeadline: (v: string) => void;
  policy: string;
  onSetPolicy: (v: string) => void;
  reserveBps: number;
  onSetReserve: (bps: number) => void;
  payees: ReservePayee[];
  onSetPayees: (p: ReservePayee[]) => void;
}) {
  const [pickerOpen, setPickerOpen] = useState(false);
  const pickerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!pickerOpen) return;
    const close = (e: MouseEvent) => {
      if (!pickerRef.current?.contains(e.target as Node)) setPickerOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [pickerOpen]);

  const memberIds = new Set(members.map((m) => m.company.id));
  const available = directory.filter((c) => !memberIds.has(c.id));
  const totalBps = members.reduce((a, m) => a + m.bps, 0);
  const reservePct = reserveBps / 100;

  return (
    <section
      className="glass reveal flex flex-col gap-4 rounded-xs p-5"
      style={{ "--i": 0 } as React.CSSProperties}
    >
      <header className="flex items-baseline justify-between gap-3">
        <h2 className="text-[15px] font-medium">Socios</h2>
        <span
          className={cn(
            "rounded-md px-1.5 py-0.5 text-[11px] font-medium",
            totalBps === 10000
              ? "bg-ok/15 text-ok"
              : "bg-bad/15 text-bad",
          )}
        >
          Suma {bpsToPct(totalBps)}
        </span>
      </header>

      <label className="flex flex-col gap-1.5">
        <span className="flex items-center justify-between text-[10px] font-medium tracking-[0.08em] text-muted-foreground uppercase">
          Fondo común (USDC)
          <span className="normal-case text-muted-foreground/70">
            cubre la garantía de oferta
          </span>
        </span>
        <input
          type="number"
          min={0}
          step={500}
          value={fundTotal}
          onChange={(e) => onSetFundTotal(Math.max(0, Number(e.target.value)))}
          className={inputCls}
        />
      </label>

      <ul className="flex flex-col gap-3">
        {members.map((m, i) => {
          const pct = m.bps / 100;
          const fund = Math.round((fundTotal * m.bps) / 10000);
          const isRep = m.company.id === representativeId;
          return (
            <li
              key={m.company.id}
              className="flex flex-col gap-2.5 rounded-xs bg-background/60 p-3"
            >
              <div className="flex items-center gap-2">
                <span
                  className="size-2.5 shrink-0 rounded-full"
                  style={{ background: memberColor(i) }}
                  aria-hidden
                />
                <span className="min-w-0 flex-1 truncate text-sm font-medium">
                  {m.company.legalName}
                </span>
                {m.company.isLocal && (
                  <span className="rounded bg-ok/15 px-1.5 py-0.5 text-[10px] font-medium text-ok">
                    LOCAL
                  </span>
                )}
                {m.company.verified ? (
                  <BadgeCheck className="size-4 shrink-0 text-ok" aria-label="Verificada" />
                ) : (
                  <CircleAlert className="size-4 shrink-0 text-bad" aria-label="Sin verificar" />
                )}
                <button
                  type="button"
                  onClick={() => onSetRepresentative(m.company.id)}
                  title={
                    isRep
                      ? "Representante de la UT (art. 1465)"
                      : "Designar representante"
                  }
                  aria-pressed={isRep}
                  className={cn(
                    "grid size-6 shrink-0 place-items-center rounded-md transition-colors",
                    isRep
                      ? "bg-gold/20 text-gold"
                      : "text-muted-foreground hover:bg-secondary hover:text-foreground",
                  )}
                >
                  <Crown className="size-3.5" aria-hidden />
                </button>
                <button
                  type="button"
                  onClick={() => onRemove(i)}
                  disabled={members.length <= 2}
                  title="Quitar socio"
                  className="grid size-6 shrink-0 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-secondary hover:text-bad disabled:pointer-events-none disabled:opacity-30"
                >
                  <Trash2 className="size-3.5" aria-hidden />
                </button>
              </div>
              <div className="flex items-center gap-3">
                <Slider
                  valuePct={pct}
                  color={memberColor(i)}
                  ariaLabel={`Participación de ${m.company.legalName}`}
                  onChange={(v) => onSetShare(i, Math.round(v * 100))}
                />
                <label className="flex w-20 shrink-0 items-center gap-1">
                  <input
                    type="number"
                    min={1}
                    max={97}
                    step={0.5}
                    value={pct}
                    onChange={(e) =>
                      onSetShare(i, Math.round(Number(e.target.value) * 100))
                    }
                    aria-label={`Porcentaje de ${m.company.legalName}`}
                    className={cn(inputCls, "w-full px-1.5 text-center tabular")}
                  />
                  <span className="text-xs text-muted-foreground">%</span>
                </label>
              </div>
              <label className="flex items-center gap-2 text-xs text-muted-foreground">
                <Wallet className="size-3.5 shrink-0" aria-hidden />
                Aporte
                <input
                  type="number"
                  min={0}
                  step={100}
                  value={fund}
                  onChange={(e) => onSetFund(i, Number(e.target.value))}
                  aria-label={`Aporte de ${m.company.legalName} al fondo común`}
                  className={cn(inputCls, "w-24 px-1.5 text-right tabular")}
                />
                USDC
                {isRep && (
                  <span className="ml-auto inline-flex items-center gap-1 text-[10px] text-gold">
                    <Crown className="size-3" aria-hidden />
                    Representante
                  </span>
                )}
              </label>
            </li>
          );
        })}
      </ul>

      <div className="relative" ref={pickerRef}>
        <button
          type="button"
          onClick={() => setPickerOpen((o) => !o)}
          disabled={available.length === 0}
          className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-dashed border-input px-3 py-2 text-sm text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground disabled:pointer-events-none disabled:opacity-50"
        >
          <Plus className="size-4" aria-hidden />
          Agregar empresa verificada
        </button>
        {pickerOpen && (
          <ul className="absolute right-0 left-0 z-20 mt-1 max-h-64 overflow-auto rounded-xs border border-border bg-popover p-1 shadow-xl">
            {available.map((c) => (
              <li key={c.id}>
                <button
                  type="button"
                  onClick={() => {
                    onAdd(c);
                    setPickerOpen(false);
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm transition-colors hover:bg-secondary"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">
                      {c.legalName}
                    </span>
                    <span className="block text-xs text-muted-foreground">
                      {c.city} · {c.rubro}
                    </span>
                  </span>
                  {c.isLocal && (
                    <span className="rounded bg-ok/15 px-1.5 py-0.5 text-[10px] font-medium text-ok">
                      LOCAL
                    </span>
                  )}
                  {c.verified ? (
                    <span className="inline-flex items-center gap-1 text-[10px] text-ok">
                      <BadgeCheck className="size-3.5" aria-hidden />
                      Verificada
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-[10px] text-bad">
                      <CircleAlert className="size-3.5" aria-hidden />
                      Pendiente
                    </span>
                  )}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="grid gap-3 border-t border-border pt-4">
        <label className="flex flex-col gap-1.5">
          <span className="text-[10px] font-medium tracking-[0.08em] text-muted-foreground uppercase">
            Deadline de firma
          </span>
          <input
            type="datetime-local"
            value={signDeadline}
            onChange={(e) => onSetSignDeadline(e.target.value)}
            className={inputCls}
          />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="text-[10px] font-medium tracking-[0.08em] text-muted-foreground uppercase">
            Póliza Garantía de Oferta N.º
          </span>
          <input
            type="text"
            value={policy}
            onChange={(e) => onSetPolicy(e.target.value)}
            placeholder="POL-2026-0000"
            className={inputCls}
          />
        </label>
      </div>

      <div className="flex flex-col gap-2 rounded-xs bg-background/60 p-3">
        <div className="flex items-center justify-between gap-3">
          <span className="text-xs font-medium">
            Reserva para gastos comunes
          </span>
          <span className="tabular text-xs font-medium text-gold">
            {reservePct.toLocaleString("es-AR")}%
          </span>
        </div>
        <Slider
          valuePct={reservePct}
          color="var(--gold)"
          ariaLabel="Porcentaje de reserva para gastos comunes"
          min={0}
          max={30}
          onChange={(v) => onSetReserve(Math.round(v * 100))}
        />
        <p className="flex items-center justify-between text-[10px] text-muted-foreground">
          <span>0%</span>
          <span>máx. 30%</span>
        </p>
        {reserveBps > 0 && (
          <div className="flex flex-col gap-2 border-t border-border pt-2">
            <p className="text-[10px] text-muted-foreground">
              El representante solo puede pagar a estas wallets autorizadas
              (máx. 4).
            </p>
            <ul className="flex flex-col gap-1.5">
              {payees.map((p, i) => (
                <li key={i} className="flex items-center gap-2">
                  <input
                    type="text"
                    value={p.label}
                    onChange={(e) =>
                      onSetPayees(
                        payees.map((x, j) =>
                          j === i ? { ...x, label: e.target.value } : x,
                        ),
                      )
                    }
                    placeholder="Etiqueta (subcontratista, impuestos…)"
                    className={cn(inputCls, "w-32 shrink-0 text-xs")}
                  />
                  <input
                    type="text"
                    value={p.wallet}
                    onChange={(e) =>
                      onSetPayees(
                        payees.map((x, j) =>
                          j === i ? { ...x, wallet: e.target.value } : x,
                        ),
                      )
                    }
                    placeholder="Wallet autorizada"
                    className={cn(inputCls, "min-w-0 flex-1 font-mono text-xs")}
                  />
                  <button
                    type="button"
                    onClick={() =>
                      onSetPayees(payees.filter((_, j) => j !== i))
                    }
                    title="Quitar destinatario"
                    className="grid size-6 shrink-0 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-secondary hover:text-bad"
                  >
                    <Trash2 className="size-3" aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
            {payees.length < 4 && (
              <button
                type="button"
                onClick={() =>
                  onSetPayees([...payees, { label: "", wallet: "" }])
                }
                className="inline-flex w-fit items-center gap-1.5 rounded-md px-2 py-1 text-xs text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
              >
                <Plus className="size-3" aria-hidden />
                Agregar destinatario
              </button>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
