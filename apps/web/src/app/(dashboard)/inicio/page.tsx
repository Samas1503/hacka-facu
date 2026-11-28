import { HashChip } from "@/components/brand/hash-chip";
import { OnchainLink } from "@/components/brand/onchain-link";
import { StatCard } from "@/components/brand/stat-card";
import { StatusBadge } from "@/components/brand/status-badge";
import { CascadeWaterfall } from "@/components/charts/cascade-waterfall";
import { FundDonut } from "@/components/charts/fund-donut";
import { LocalShareMeter } from "@/components/charts/local-share-meter";
import { ShareBar } from "@/components/charts/share-bar";
import { SignatureBars } from "@/components/charts/signature-bars";
import { bpsToPct, formatUsdc } from "@/lib/format";
import { demoConsortium as c, demoPayment as p } from "@/shared/mocks/demo";

export const metadata = { title: "Inicio" };

export default function InicioPage() {
  const localBps = c.members.filter((m) => m.isLocal).reduce((a, m) => a + m.bps, 0);
  const required = c.members.reduce((a, m) => a + m.fund, 0);
  const deposited = c.members.filter((m) => m.state === "signed").reduce((a, m) => a + m.fund, 0);
  const signed = c.members.filter((m) => m.state === "signed").length;

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-6">
      <div className="flex flex-wrap items-center gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">{c.name}</h1>
          <p className="text-sm text-muted-foreground">{c.tender}</p>
        </div>
        <StatusBadge status={c.status} className="ml-auto" />
        <HashChip value={c.contractHash} label="Contrato" />
        <OnchainLink value={c.pda} />
      </div>

      <div className="grid items-start gap-4 md:grid-cols-3">
        <StatCard
          label="Cupo local"
          value={bpsToPct(localBps)}
          delta={{ text: localBps >= c.requiredLocalBps ? "supera el mínimo" : "no alcanza", good: localBps >= c.requiredLocalBps }}
        >
          <LocalShareMeter localBps={localBps} requiredBps={c.requiredLocalBps} />
        </StatCard>

        <FundDonut deposited={deposited} required={required} signed={signed} total={c.members.length} />

        <StatCard label="Firmas de los socios" value={`${signed}/${c.members.length}`}>
          <SignatureBars members={c.members.map((m) => ({ name: m.name.split(" ")[0], state: m.state }))} />
        </StatCard>
      </div>

      <div className="grid items-start gap-4 md:grid-cols-3">
        <StatCard label="Participación" value="100%">
          <ShareBar members={c.members} />
        </StatCard>
        <StatCard label="Último cobro · certificado de obra N.º 3" value={formatUsdc(p.amount)} className="md:col-span-2">
          <CascadeWaterfall {...p} />
          <p className="text-xs text-muted-foreground">
            Liquidación simulada · comisión 0,5% → reserva para gastos comunes 10% → socios por participación
          </p>
        </StatCard>
      </div>
    </div>
  );
}
