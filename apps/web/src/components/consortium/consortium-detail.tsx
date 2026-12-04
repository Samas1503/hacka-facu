"use client";

import {
  BadgeCheck,
  CircleDashed,
  CircleX,
  Coins,
  Lock,
  LogOut,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { HashChip } from "@/components/brand/hash-chip";
import { OnchainLink } from "@/components/brand/onchain-link";
import { Panel } from "@/components/brand/panel";
import { StatusBadge } from "@/components/brand/status-badge";
import { ActionStrip } from "@/components/consortium/action-strip";
import { EventTimeline } from "@/components/consortium/event-timeline";
import { LifecycleSteps } from "@/components/consortium/lifecycle-steps";
import { MembersTable } from "@/components/consortium/members-table";
import { SealedCertificate } from "@/components/consortium/sealed-certificate";
import {
  TxDialog,
  type PendingAction,
} from "@/components/consortium/tx-dialog";
import { FundCapsules } from "@/components/charts/fund-capsules";
import { useRole } from "@/components/layout/role-context";
import { apiFetch, apiErrorMessage } from "@/lib/api-client";
import { signSendAndConfirm } from "@/lib/solana-tx";
import { PrepareTxResponse } from "@consorcios/shared/api/consortia";
import { CountUp } from "@/components/motion/count-up";
import {
  bpsToPct,
  formatDateTime,
  formatUsdc,
} from "@/lib/format";
import { cn } from "@/lib/utils";
import type { ConsortiumStatus } from "@consorcios/shared/domain";
import {
  fakeTx,
  fundDeposited,
  fundRequired,
  localShareBps,
  type ConsortiumEvent,
  type ConsortiumMock,
} from "@consorcios/shared/mocks/consorcios";

const SEALED_PLUS: ConsortiumStatus[] = ["SEALED", "AWARDED", "LOST", "CLOSED"];

type StepId = "OPEN" | "SEALED" | "AWARDED" | "LOST" | "REFUNDED" | "CLOSED";

const STATUS_NOTE: Record<
  Exclude<ConsortiumStatus, "OPEN" | "DRAFT">,
  { icon: LucideIcon; text: (c: ConsortiumMock) => string }
> = {
  SEALED: {
    icon: Lock,
    text: (c) =>
      `Sellado el ${formatDateTime(c.sealedAt ?? c.deadline)} · ahora la minera revisa y adjudica.`,
  },
  AWARDED: {
    icon: BadgeCheck,
    text: (c) =>
      `Adjudicado por ${c.miningCompany} · los cobros por certificado se reparten según participación.`,
  },
  LOST: {
    icon: CircleX,
    text: () =>
      "No adjudicado · el Fondo Común queda por liberar y cada socio recupera su aporte.",
  },
  REFUNDED: {
    icon: CircleDashed,
    text: () => "Reembolsado · cada socio recuperó el 100% de su aporte.",
  },
  CLOSED: {
    icon: Lock,
    text: () => "Cerrado · el Fondo Común ya se liberó entre los socios.",
  },
};

/** Detalle del consorcio: firma, fondeo, outcome y liberación. */
export function ConsortiumDetail({
  initial,
  onConfirmed,
}: {
  initial: ConsortiumMock;
  /** Refetch del loader: corre después de confirmar una tx en el backend. */
  onConfirmed?: () => void;
}) {
  const { role } = useRole();
  const [c, setC] = useState(initial);
  const firstSync = useRef(true);
  // Cuando el loader trae datos frescos post-confirmación, el estado real
  // reemplaza al optimista (la cadena es la fuente de verdad).
  useEffect(() => {
    if (firstSync.current) {
      firstSync.current = false;
      return;
    }
    setC(initial);
  }, [initial]);
  const [pending, setPending] = useState<PendingAction | null>(null);
  const [justSealed, setJustSealed] = useState(false);
  // `expired` se conoce recién en el cliente para no divergir del SSR
  // (mismo patrón que la cuenta regresiva de ActionStrip).
  const expired = useSyncExternalStore(
    (cb) => {
      const t = setInterval(cb, 5000);
      return () => clearInterval(t);
    },
    () => Date.now() > new Date(c.deadline).getTime(),
    () => false,
  );

  const me = c.members.find((m) => m.roleId === role.id);
  const isRep = c.representativeRoleId === role.id;
  const required = fundRequired(c);
  const deposited = fundDeposited(c);
  const localBps = localShareBps(c);
  const signedCount = c.members.filter((m) => m.state === "signed").length;
  const nowIso = () => new Date().toISOString();

  const ev = (
    label: string,
    tx: string,
    detail?: string,
  ): ConsortiumEvent => ({ label, detail, at: nowIso(), tx });

  // ---- acciones (todas pasan por el modal de confirmación) -----------------
  const sign = () =>
    me &&
    setPending({
      kind: "sign-fund",
      title: "Firmar y depositar",
      description:
        "Firmás el contrato de la UTE y depositás tu aporte en el Fondo Común (escrow). Si el plazo vence sin todas las firmas, te devuelven el 100%.",
      amount: me.fund,
      sig: fakeTx(`sign-${c.id}-${me.name}-${c.events.length}`),
    });

  const withdraw = () =>
    me &&
    setPending({
      kind: "withdraw",
      title: "Retirarme del consorcio",
      description:
        "Salís antes del sellado: recuperás tu aporte y tu firma queda anulada. Los demás socios pueden completar o rearmar la UTE.",
      amount: me.fund,
      sig: fakeTx(`withdraw-${c.id}-${me.name}-${c.events.length}`),
    });

  const refund = () =>
    setPending({
      kind: "refund",
      title: "Ejecutar reembolso",
      description:
        "El plazo venció sin todas las firmas. Cada socio que depositó recupera el 100% de su aporte — lo puede ejecutar cualquiera.",
      amount: deposited,
      lines: c.members
        .filter((m) => m.state === "signed")
        .map((m) => `${m.name} recupera ${formatUsdc(m.fund)}`),
      sig: fakeTx(`refund-${c.id}-${c.events.length}`),
    });

  const outcome = (awarded: boolean) =>
    setPending({
      kind: "outcome",
      title: awarded ? "Marcar adjudicado" : "Marcar no adjudicado",
      description: awarded
        ? "Informás on-chain que la minera adjudicó la licitación a la UTE. Habilita los cobros por certificado de obra."
        : "Informás on-chain que la UTE no se adjudicó. Después, cualquiera puede liberar el Fondo Común.",
      lines: awarded
        ? [`Representante: ${me?.name ?? ""} (Art. 1465)`]
        : [
            `Representante: ${me?.name ?? ""} (Art. 1465)`,
            "Cada socio va a recuperar su aporte al liberar el fondo",
          ],
      awarded,
      sig: fakeTx(`outcome-${awarded}-${c.id}-${c.events.length}`),
    });

  const release = () =>
    setPending({
      kind: "release",
      title: "Liberar fondo",
      description:
        "Devuelve a cada socio su aporte del Fondo Común y cierra el consorcio on-chain.",
      amount: deposited,
      lines: c.members
        .filter((m) => m.state === "signed")
        .map((m) => `${m.name} recupera ${formatUsdc(m.fund)}`),
      sig: fakeTx(`release-${c.id}-${c.events.length}`),
    });

  // ---- aplicación al estado local (TODO(chain): confirmar vía API) --------
  const apply = (p: PendingAction) => {
    setC((prev) => {
      switch (p.kind) {
        case "sign-fund": {
          const mine = prev.members.find((m) => m.roleId === role.id);
          if (!mine) return prev;
          const members = prev.members.map((m) =>
            m.roleId === role.id
              ? { ...m, state: "signed" as const, signTx: p.sig }
              : m,
          );
          const events = [
            ...prev.events,
            ev(`${mine.name} firmó y depositó`, p.sig, `${formatUsdc(mine.fund)} al Fondo Común`),
          ];
          if (members.every((m) => m.state === "signed")) {
            events.push(
              ev(
                "Consorcio sellado",
                fakeTx(`seal-${prev.id}-${prev.events.length}`),
                "ConsortiumSealed · firmaron todos los socios",
              ),
            );
            setJustSealed(true);
            return { ...prev, status: "SEALED", sealedAt: nowIso(), members, events };
          }
          return { ...prev, members, events };
        }
        case "withdraw": {
          const mine = prev.members.find((m) => m.roleId === role.id);
          if (!mine) return prev;
          return {
            ...prev,
            members: prev.members.map((m) =>
              m.roleId === role.id
                ? { ...m, state: "pending" as const, signTx: undefined }
                : m,
            ),
            events: [
              ...prev.events,
              ev(`${mine.name} se retiró`, p.sig, `${formatUsdc(mine.fund)} devueltos`),
            ],
          };
        }
        case "refund":
          return {
            ...prev,
            status: "REFUNDED",
            closedAt: nowIso(),
            events: [
              ...prev.events,
              ev("Reembolso ejecutado", p.sig, `Venció el plazo · ${formatUsdc(fundDeposited(prev))} devueltos`),
            ],
          };
        case "outcome": {
          const awarded = p.awarded === true;
          return {
            ...prev,
            status: awarded ? "AWARDED" : "LOST",
            events: [
              ...prev.events,
              ev(
                awarded ? "Adjudicado por la minera" : "No adjudicado",
                p.sig,
                `set_outcome(${awarded ? "awarded" : "lost"})`,
              ),
            ],
          };
        }
        case "release":
          return {
            ...prev,
            status: "CLOSED",
            closedAt: nowIso(),
            events: [
              ...prev.events,
              ev("Fondo liberado y consorcio cerrado", p.sig, `${formatUsdc(fundDeposited(prev))} devueltos a los socios`),
            ],
          };
      }
    });
  };

  const executeAction = async (p: PendingAction): Promise<string> => {
    try {
      const prepared = await apiFetch(`/api/consortia/${c.id}/tx/${p.kind}`, PrepareTxResponse, {
        method: "POST",
        body: p.kind === "outcome" ? { awarded: p.awarded === true } : {},
      });
      const result = await signSendAndConfirm(prepared, role.id);
      onConfirmed?.();
      return result.signature;
    } catch (err) {
      throw new Error(apiErrorMessage(err));
    }
  };

  // ---- acciones secundarias según rol y estado -----------------------------
  const actions: { key: string; label: string; icon: LucideIcon; primary: boolean; onClick: () => void }[] = [];
  if (c.status === "OPEN" && me?.state === "signed" && !expired)
    actions.push({ key: "withdraw", label: "Retirarme", icon: LogOut, primary: false, onClick: withdraw });
  if (c.status === "SEALED" && isRep) {
    actions.push(
      { key: "won", label: "Marcar adjudicado", icon: BadgeCheck, primary: true, onClick: () => outcome(true) },
      { key: "lost", label: "Marcar no adjudicado", icon: CircleX, primary: false, onClick: () => outcome(false) },
    );
  }
  // release_fund: solo el representante si Awarded; cualquiera si Lost.
  if ((c.status === "AWARDED" && isRep) || c.status === "LOST")
    actions.push({ key: "release", label: "Liberar fondo", icon: Coins, primary: true, onClick: release });

  const note = c.status !== "OPEN" && c.status !== "DRAFT" ? STATUS_NOTE[c.status] : null;

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-4">
      <section className="glass reveal flex flex-col gap-6 rounded-xs p-5 md:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="flex flex-col gap-1.5">
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-[32px] leading-[1.05] font-medium tracking-[-0.03em] text-balance">
                {c.name}
              </h1>
              <StatusBadge status={c.status} />
            </div>
            <p className="text-sm text-muted-foreground">{c.tender}</p>
            <p className="text-xs text-muted-foreground">
              Representante (Art. 1465):{" "}
              <span className="text-foreground">
                {c.members.find((m) => m.roleId === c.representativeRoleId)?.name}
              </span>
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <HashChip value={c.contractHash} label="Contrato" />
            <OnchainLink value={c.pda}>Ver en Solscan</OnchainLink>
          </div>
        </div>

        <LifecycleSteps
          current={c.status as StepId}
          viaLost={c.events.some((e) => e.label === "No adjudicado")}
        />

        {c.status === "OPEN" ? (
          <ActionStrip consortium={c} onSign={sign} onRefund={refund} />
        ) : (
          note && (
            <div className="flex items-center gap-3 rounded-xs bg-background/60 p-4">
              <note.icon
                className={cn(
                  "size-5 shrink-0",
                  c.status === "AWARDED" ? "text-ok" : "text-muted-foreground",
                )}
                aria-hidden
              />
              <p className="text-sm text-muted-foreground">{note.text(c)}</p>
            </div>
          )
        )}

        {actions.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {actions.map((a) => (
              <button
                key={a.key}
                type="button"
                onClick={a.onClick}
                className={cn(
                  "inline-flex items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-medium transition-colors",
                  a.primary
                    ? "bg-action text-primary-foreground transition-[filter] hover:brightness-110 active:brightness-95"
                    : "bg-secondary hover:bg-track",
                )}
              >
                <a.icon className="size-4" aria-hidden />
                {a.label}
              </button>
            ))}
          </div>
        )}
      </section>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-5">
        <div className="reveal min-w-0 lg:col-span-3" style={{ "--i": 1 } as React.CSSProperties}>
          <Panel
            title="Socios"
            aside={`${signedCount} de ${c.members.length} firmaron`}
          >
            <MembersTable
              members={c.members.map((m) => ({ ...m, tx: m.signTx }))}
              youRoleId={role.id}
            />
            <p
              className={cn(
                "mt-4 flex items-center gap-2 border-t border-border pt-3 text-xs",
                localBps >= c.requiredLocalBps ? "text-ok" : "text-bad",
              )}
            >
              Cupo local {bpsToPct(localBps)} · mínimo {bpsToPct(c.requiredLocalBps)} (Dec. 290/24)
            </p>
          </Panel>
        </div>
        <div className="reveal min-w-0 lg:col-span-2" style={{ "--i": 2 } as React.CSSProperties}>
          <Panel title="Fondo Común" aside="en escrow">
            <FundCapsules
              members={c.members.map((m) => ({
                short: m.name.split(" ")[0],
                name: m.name,
                fund: m.fund,
                signed: m.state === "signed",
              }))}
            />
            <dl className="mt-6 grid grid-cols-2 gap-4">
              <div className="flex flex-col gap-1">
                <dt className="text-[10px] font-medium tracking-[0.08em] text-muted-foreground uppercase">
                  Depositado · USDC
                </dt>
                <dd className="text-2xl leading-none font-light tracking-tight">
                  <CountUp value={deposited} />
                </dd>
              </div>
              <div className="flex flex-col gap-1">
                <dt className="text-[10px] font-medium tracking-[0.08em] text-muted-foreground uppercase">
                  Requerido · USDC
                </dt>
                <dd className="text-2xl leading-none font-light tracking-tight">
                  <CountUp value={required} />
                </dd>
              </div>
            </dl>
            <p className="mt-4 flex items-center justify-between border-t border-border pt-3 text-xs text-muted-foreground">
              Vault del consorcio
              <OnchainLink value={c.vault} />
            </p>
          </Panel>
        </div>
      </div>

      {SEALED_PLUS.includes(c.status) && (
        <SealedCertificate name={c.name} pda={c.pda} fresh={justSealed} />
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-5">
        <div className="reveal min-w-0 lg:col-span-3" style={{ "--i": 4 } as React.CSSProperties}>
          <Panel title="Actividad on-chain" aside="Solana Devnet">
            <EventTimeline events={c.events} />
          </Panel>
        </div>
        <div className="reveal min-w-0 lg:col-span-2" style={{ "--i": 5 } as React.CSSProperties}>
          <Panel title="Datos on-chain">
            <dl className="flex flex-col gap-3 text-sm">
              {[
                ["Consorcio (PDA)", c.pda],
                ["Vault del fondo", c.vault],
              ].map(([label, v]) => (
                <div key={label} className="flex items-center justify-between gap-3">
                  <dt className="text-muted-foreground">{label}</dt>
                  <dd>
                    <HashChip value={v} />
                  </dd>
                </div>
              ))}
              <div className="flex items-center justify-between gap-3">
                <dt className="text-muted-foreground">Hash del contrato</dt>
                <dd>
                  <HashChip value={c.contractHash} />
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-muted-foreground">Póliza de garantía</dt>
                <dd className="text-right">
                  {c.bidPolicy}
                  <span className="block text-xs text-muted-foreground">
                    informada, no custodiada
                  </span>
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-muted-foreground">Creado</dt>
                <dd>{formatDateTime(c.createdAt)}</dd>
              </div>
            </dl>
          </Panel>
        </div>
      </div>

      <TxDialog
        pending={pending}
        execute={executeAction}
        onDone={apply}
        onClose={() => setPending(null)}
      />
    </div>
  );
}
