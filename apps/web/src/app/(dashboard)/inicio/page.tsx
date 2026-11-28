import { HashChip } from "@/components/brand/hash-chip";
import { OnchainLink } from "@/components/brand/onchain-link";
import { Panel } from "@/components/brand/panel";
import { StatusBadge } from "@/components/brand/status-badge";
import { CascadeWaterfall } from "@/components/charts/cascade-waterfall";
import { LocalShareMeter } from "@/components/charts/local-share-meter";
import { ActionStrip } from "@/components/consortium/action-strip";
import { LifecycleSteps } from "@/components/consortium/lifecycle-steps";
import { MembersFund } from "@/components/consortium/members-fund";
import { formatUsdc } from "@/lib/format";
import { demoConsortium as c, demoPayment as p } from "@/shared/mocks/demo";

export const metadata = { title: "Inicio" };

export default function InicioPage() {
  const localBps = c.members.filter((m) => m.isLocal).reduce((a, m) => a + m.bps, 0);
  const locals = c.members.filter((m) => m.isLocal);

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-5">
      <section className="flex flex-col gap-6 rounded-2xl bg-card p-5 md:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="flex flex-col gap-1.5">
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-2xl font-semibold tracking-tight text-balance">{c.name}</h1>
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

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Panel title="Socios y Fondo Común" aside="Si falta una firma al vencer, cada socio recupera el 100%">
          <MembersFund members={c.members} />
        </Panel>
        <Panel title="Cupo local">
          <div className="flex flex-col gap-5">
            <LocalShareMeter localBps={localBps} requiredBps={c.requiredLocalBps} />
            <p className="border-t border-border pt-4 text-sm text-muted-foreground">
              Aporta el cupo: {locals.map((m) => m.name).join(", ")}, inscripta en el Registro de Proveedores Locales.
            </p>
          </div>
        </Panel>
      </div>

      <Panel title={`Último cobro: ${p.reference}`} aside={<span className="text-foreground">{formatUsdc(p.amount)}</span>}>
        <CascadeWaterfall {...p} />
        <p className="mt-4 text-sm text-muted-foreground">
          Simulación. Primero se descuenta la comisión, después la reserva para gastos comunes y el resto se reparte según la participación de cada socio.
        </p>
      </Panel>
    </div>
  );
}
