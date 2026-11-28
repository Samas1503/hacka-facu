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
import { bpsToPct, memberColor } from "@/lib/format";
import {
  demoConsortium as c,
  demoPayment as p,
  demoPaymentHistory as history,
} from "@/shared/mocks/demo";

export const metadata = { title: "Inicio" };

export default function InicioPage() {
  const localBps = c.members
    .filter((m) => m.isLocal)
    .reduce((a, m) => a + m.bps, 0);
  const required = c.members.reduce((a, m) => a + m.fund, 0);
  const deposited = c.members
    .filter((m) => m.state === "signed")
    .reduce((a, m) => a + m.fund, 0);
  const totalCollected = history.reduce((a, x) => a + x.amount, 0);
  const lastDistributed = p.shares.reduce((a, x) => a + x.amount, 0);
  const growth = Math.round(
    ((history.at(-1)!.amount - history.at(-2)!.amount) /
      history.at(-2)!.amount) *
      100,
  );

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-4">
      <section className="glass reveal flex flex-col gap-6 rounded-2xl p-5 md:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="flex flex-col gap-1.5">
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-2xl font-medium tracking-tight text-balance">
                {c.name}
              </h1>
              <StatusBadge status={c.status} />
            </div>
            <p className="text-sm text-muted-foreground">{c.tender}</p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <HashChip value={c.contractHash} label="Contrato" />
            <OnchainLink value={c.pda}>Ver en Solscan</OnchainLink>
          </div>
        </div>
        <LifecycleSteps current="OPEN" />
        <ActionStrip consortium={c} />
      </section>

      <div className="grid gap-4 md:grid-cols-3">
        <VizCard
          title="Fondo Común"
          subtitle="en escrow"
          index={1}
          delta={`${Math.round((deposited / required) * 100)}%`}
          href="/consorcios"
          stats={[
            {
              label: "Depositado · USDC",
              value: <CountUp value={deposited} />,
            },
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
          delta={`+${bpsToPct(localBps - c.requiredLocalBps)} sobre el mínimo`}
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
                <span
                  className={`ml-auto ${m.isLocal ? "text-gold" : "text-foreground"}`}
                >
                  {bpsToPct(m.bps)}
                </span>
              </li>
            ))}
            <li className="flex items-center gap-2">
              <span className="h-2.5 w-0.5 rounded-full bg-gold" aria-hidden />
              <span className="text-muted-foreground">Mínimo</span>
              <span className="ml-auto text-foreground">
                {bpsToPct(c.requiredLocalBps)}
              </span>
            </li>
          </ul>
        </VizCard>

        <VizCard
          title="Cobros"
          subtitle="por certificado"
          index={3}
          delta={`${growth >= 0 ? "+" : ""}${growth}%`}
          href="/cobros"
          stats={[
            {
              label: "Cobrado · USDC",
              value: <CountUp value={totalCollected / 1000} suffix="k" />,
            },
            {
              label: "Último reparto · USDC",
              value: <CountUp value={lastDistributed / 1000} decimals={1} suffix="k" />,
            },
          ]}
        >
          <PaymentCapsules payments={history} />
        </VizCard>
      </div>

      <div className="grid gap-4 lg:grid-cols-5">
        <VizCard
          index={4}
          title="Último cobro"
          subtitle={`${p.consortium} · ${p.reference}`}
          className="lg:col-span-3"
        >
          <CascadeStems {...p} />
          <p className="mt-3 text-xs text-muted-foreground">
            Simulación: comisión, después la reserva para gastos comunes, y el
            resto a cada socio según su participación.
          </p>
        </VizCard>
        <VizCard
          index={5}
          title="Socios"
          subtitle={c.name}
          className="lg:col-span-2"
        >
          <MembersTable members={c.members} />
        </VizCard>
      </div>
    </div>
  );
}
