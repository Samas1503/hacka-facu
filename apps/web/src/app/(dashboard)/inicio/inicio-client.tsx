"use client";

import Link from "next/link";
import { HashChip } from "@/components/brand/hash-chip";
import { OnchainLink } from "@/components/brand/onchain-link";
import { StatusBadge } from "@/components/brand/status-badge";
import { VizCard } from "@/components/brand/viz-card";
import { CascadeStems } from "@/components/charts/cascade-stems";
import { FundCapsules } from "@/components/charts/fund-capsules";
import { PaymentCapsules } from "@/components/charts/payment-capsules";
import { RadialTicks } from "@/components/charts/radial-ticks";
import { CountUp } from "@/components/motion/count-up";
import { ActionStrip } from "@/components/consortium/action-strip";
import { LifecycleSteps } from "@/components/consortium/lifecycle-steps";
import { MembersTable } from "@/components/consortium/members-table";
import { useRole } from "@/components/layout/role-context";
import { apiFetch } from "@/lib/api-client";
import { microToUsdc } from "@/lib/api-adapters";
import { getDemoWallets, type DemoWalletRole } from "@/lib/demo-wallets";
import { useApiQuery } from "@/lib/use-api-query";
import { bpsToPct, memberColor } from "@/lib/format";
import {
  GetConsortiumResponse,
  ListConsortiaResponse,
} from "@consorcios/shared/api/consortia";
import { ListPaymentsResponse } from "@consorcios/shared/api/payments";
import { ListTendersResponse } from "@consorcios/shared/api/tenders";
import type { ConsortiumMock } from "@consorcios/shared/mocks/consorcios";
import { paymentToRow } from "../cobros/cobros-data";

function roleForWallet(wallet: string): string {
  const wallets = getDemoWallets();
  const hit =
    wallets &&
    (Object.entries(wallets).find(([, w]) => w.publicKey === wallet)?.[0] as
      | DemoWalletRole
      | undefined);
  return hit ?? wallet.slice(0, 8);
}

/** Consorcio destacado adaptado a la forma visual del dashboard. */
function toMockShape(d: {
  id: string;
  name: string;
  status: ConsortiumMock["status"];
  consortiumPda: string | null;
  contractHash: string | null;
  deadlineAt: string;
  createdAt: string;
  requiredLocalBps: number;
  members: {
    memberWallet: string;
    legalName: string;
    shareBps: number;
    isLocalJujuy: boolean;
    fundAmount: string;
    signedAt: string | null;
  }[];
  tenderTitle: string;
  representativeCompanyId: string | null;
  representativeWallet?: string;
}): ConsortiumMock {
  return {
    id: d.id,
    name: d.name,
    tender: d.tenderTitle,
    miningCompany: "Minera según pliego",
    status: d.status,
    pda: d.consortiumPda ?? "pendiente-de-creacion",
    vault: d.consortiumPda ?? "pendiente-de-creacion",
    contractHash: d.contractHash ?? "0".repeat(64),
    bidPolicy: "—",
    deadline: d.deadlineAt,
    requiredLocalBps: d.requiredLocalBps,
    representativeRoleId: d.representativeWallet
      ? roleForWallet(d.representativeWallet)
      : "",
    createdAt: d.createdAt,
    members: d.members.map((m) => ({
      roleId: roleForWallet(m.memberWallet),
      name: m.legalName,
      city: m.isLocalJujuy ? "Jujuy" : "Fuera de Jujuy",
      bps: m.shareBps,
      isLocal: m.isLocalJujuy,
      fund: microToUsdc(m.fundAmount),
      state: m.signedAt ? "signed" : "pending",
    })),
    events: [],
  };
}

export function InicioClient() {
  const { session } = useRole();

  const q = useApiQuery(`inicio:${session.authVersion}`, async () => {
    const [list, tenders] = await Promise.all([
      apiFetch("/api/consortia?limit=100", ListConsortiaResponse),
      apiFetch("/api/tenders?limit=100", ListTendersResponse),
    ]);
    if (list.items.length === 0) return { consortium: null, rows: [], count: list.items.length };
    // El más “activo”: adjudicado primero, si no el primero de la lista.
    const summary =
      list.items.find((c) => c.status === "AWARDED") ??
      list.items.find((c) => c.status === "OPEN" || c.status === "SEALED") ??
      list.items[0];
    const detail = await apiFetch(`/api/consortia/${summary.id}`, GetConsortiumResponse);
    const payments = await apiFetch(
      `/api/consortia/${summary.id}/payments`,
      ListPaymentsResponse,
    ).catch(() => ({ items: [], total: 0, limit: 50, offset: 0 }));
    const tender = tenders.items.find((t) => t.id === detail.tenderId);
    const rep = detail.members.find((m) => m.companyId === detail.representativeCompanyId);
    return {
      count: list.items.length,
      consortium: toMockShape({
        ...detail,
        tenderTitle: tender?.title ?? "Pliego",
        requiredLocalBps: tender?.requiredLocalBps ?? 3000,
        representativeWallet: rep?.memberWallet,
      }),
      rows: payments.items.map(paymentToRow),
    };
  });

  if (session.status === "signing-in" || q.loading) {
    return (
      <div className="mx-auto flex max-w-6xl flex-col gap-4">
        <div className="glass h-40 animate-pulse rounded-xs" />
        <div className="grid gap-4 md:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="glass h-64 animate-pulse rounded-xs" />
          ))}
        </div>
      </div>
    );
  }

  if (q.error || !q.data) {
    return (
      <div className="mx-auto flex max-w-3xl flex-col items-center gap-4 py-16 text-center">
        <p className="text-sm text-bad">{q.error?.message ?? "No se pudo cargar"}</p>
        <button type="button" onClick={q.refetch} className="rounded-lg bg-secondary px-4 py-2 text-sm font-medium hover:bg-track">
          Reintentar
        </button>
      </div>
    );
  }

  if (!q.data.consortium) {
    return (
      <div className="mx-auto flex max-w-6xl flex-col gap-4">
        <section className="glass reveal flex flex-col items-start gap-3 rounded-xs p-6">
          <h1 className="text-[32px] leading-[1.05] font-medium tracking-[-0.03em] text-balance">
            Todavía no participás de ningún consorcio
          </h1>
          <p className="max-w-xl text-sm text-muted-foreground">
            Entrá a una licitación abierta, armá tu UTE con otras PyMEs
            verificadas y el escrow on-chain empieza a custodiar el Fondo
            Común.
          </p>
          <Link
            href="/licitaciones"
            className="rounded-lg bg-action px-4 py-2.5 text-sm font-medium text-primary-foreground transition-[filter] hover:brightness-110"
          >
            Ver licitaciones
          </Link>
        </section>
      </div>
    );
  }

  const c = q.data.consortium;
  const rows = q.data.rows;
  const localBps = c.members.filter((m) => m.isLocal).reduce((a, m) => a + m.bps, 0);
  const required = c.members.reduce((a, m) => a + m.fund, 0);
  const deposited = c.members
    .filter((m) => m.state === "signed")
    .reduce((a, m) => a + m.fund, 0);
  const totalCollected = rows.reduce((a, x) => a + x.amount, 0);
  const last = rows.at(-1);
  const history = rows.map((r) => ({ label: r.label, amount: r.amount }));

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
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {c.contractHash !== "0".repeat(64) && (
              <HashChip value={c.contractHash} label="Contrato" />
            )}
            {c.pda !== "pendiente-de-creacion" && (
              <OnchainLink value={c.pda}>Ver en Solscan</OnchainLink>
            )}
            <Link
              href={`/consorcios/${c.id}`}
              className="rounded-lg bg-secondary px-3.5 py-2 text-sm font-medium transition-colors hover:bg-track"
            >
              Abrir consorcio
            </Link>
          </div>
        </div>
        <LifecycleSteps current={c.status === "DRAFT" ? "OPEN" : c.status} />
        <ActionStrip consortium={c} />
      </section>

      <div className="grid gap-4 md:grid-cols-3">
        <VizCard
          title="Fondo Común"
          subtitle="en escrow"
          index={1}
          delta={required > 0 ? `${Math.round((deposited / required) * 100)}%` : undefined}
          href={`/consorcios/${c.id}`}
          stats={[
            { label: "Depositado · USDC", value: <CountUp value={deposited} /> },
            { label: "Requerido · USDC", value: <CountUp value={required} /> },
          ]}
        >
          <FundCapsules
            members={c.members.map((m) => ({
              short: m.name.split(" ")[0],
              name: m.name,
              fund: m.fund,
              signed: m.state === "signed",
            }))}
          />
        </VizCard>

        <VizCard
          index={2}
          title="Cupo local"
          subtitle="Dec. 290/24"
          delta={
            localBps >= c.requiredLocalBps
              ? `+${bpsToPct(localBps - c.requiredLocalBps)} sobre el mínimo`
              : undefined
          }
        >
          <RadialTicks
            valueBps={localBps}
            thresholdBps={c.requiredLocalBps}
            label="Participación local"
          />
          <ul className="mt-5 grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs">
            {c.members.map((m, i) => (
              <li key={m.name} className="flex items-center gap-2">
                <span
                  className="size-1.5 rounded-full"
                  style={{ background: memberColor(i) }}
                  aria-hidden
                />
                <span className="truncate text-muted-foreground">
                  {m.name.split(" ")[0]}
                </span>
                <span className={`ml-auto ${m.isLocal ? "text-gold" : "text-foreground"}`}>
                  {bpsToPct(m.bps)}
                </span>
              </li>
            ))}
            <li className="flex items-center gap-2">
              <span className="h-2.5 w-0.5 rounded-full bg-gold" aria-hidden />
              <span className="text-muted-foreground">Mínimo</span>
              <span className="ml-auto text-foreground">{bpsToPct(c.requiredLocalBps)}</span>
            </li>
          </ul>
        </VizCard>

        <VizCard
          title="Cobros"
          subtitle="por certificado"
          index={3}
          href="/cobros"
          stats={[
            {
              label: "Cobrado · USDC",
              value: <CountUp value={totalCollected / 1000} suffix="k" />,
            },
            {
              label: "Último certificado · USDC",
              value: <CountUp value={(last?.amount ?? 0) / 1000} decimals={1} suffix="k" />,
            },
          ]}
        >
          {history.length > 0 ? (
            <PaymentCapsules payments={history} />
          ) : (
            <p className="text-xs text-muted-foreground">
              Sin certificados cobrados todavía.
            </p>
          )}
        </VizCard>
      </div>

      <div className="grid gap-4 lg:grid-cols-5">
        <VizCard
          index={4}
          title="Último cobro"
          subtitle={last ? `${c.name} · ${last.reference}` : c.name}
          className="lg:col-span-3"
        >
          {last ? (
            <CascadeStems
              amount={last.amount}
              fee={last.fee}
              reserve={last.reserve}
              shares={last.shares.map((s) => ({ name: s.legalName, amount: s.amount }))}
            />
          ) : (
            <p className="text-sm text-muted-foreground">
              Cuando la minera liquide el primer certificado, acá se ve el
              reparto real: comisión, reserva y la parte de cada socio.
            </p>
          )}
        </VizCard>
        <VizCard index={5} title="Socios" subtitle={c.name} className="lg:col-span-2">
          <MembersTable members={c.members} />
        </VizCard>
      </div>
    </div>
  );
}
