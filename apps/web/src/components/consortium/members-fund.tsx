import { CircleCheck, CircleDashed } from "lucide-react";
import { bpsToPct, formatNumber, formatUsdc, memberColor } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { DemoConsortium } from "@/shared/mocks/demo";

/**
 * Socios + Fondo Común en un solo lugar: la barra se llena con el aporte de cada socio en su color
 * (los que faltan quedan como carril vacío), y la tabla dice quién firmó.
 */
export function MembersFund({ members }: { members: DemoConsortium["members"] }) {
  const required = members.reduce((a, m) => a + m.fund, 0);
  const deposited = members.filter((m) => m.state === "signed").reduce((a, m) => a + m.fund, 0);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3">
        <div className="flex items-baseline justify-between gap-4">
          <p className="text-sm text-muted-foreground">
            <span className="text-2xl font-medium tracking-tight text-foreground">{formatNumber(deposited)}</span>
            {" "}de {formatUsdc(required)} depositados
          </p>
          <span className="text-sm text-muted-foreground">{Math.round((deposited / required) * 100)}%</span>
        </div>
        <div className="flex h-2.5 gap-0.5" role="img" aria-label={`Fondo Común: ${formatUsdc(deposited)} de ${formatUsdc(required)}`}>
          {members.map((m, i) => (
            <div
              key={m.name}
              title={`${m.name}: ${formatUsdc(m.fund)} ${m.state === "signed" ? "depositados" : "pendientes"}`}
              className="h-full first:rounded-l-full last:rounded-r-full"
              style={{ flexGrow: m.fund, flexBasis: 0, background: m.state === "signed" ? memberColor(i) : "var(--track)" }}
            />
          ))}
        </div>
      </div>

      <table className="w-full text-sm">
        <thead className="sr-only">
          <tr>
            <th>Socio</th>
            <th>Participación</th>
            <th>Aporte</th>
            <th>Estado</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {members.map((m, i) => (
            <tr key={m.name}>
              <td className="py-3 pr-3">
                <div className="flex items-center gap-2.5">
                  <span className="size-2.5 shrink-0 rounded-full" style={{ background: memberColor(i) }} aria-hidden />
                  <div className="flex min-w-0 flex-col">
                    <span className="truncate font-medium">{m.name}</span>
                    <span className="text-xs text-muted-foreground">
                      {m.city}
                      {m.isLocal && <span className="ml-1.5 text-ok">· Proveedor local</span>}
                    </span>
                  </div>
                </div>
              </td>
              <td className="py-3 pr-3 text-right text-muted-foreground">{bpsToPct(m.bps)}</td>
              <td className="hidden py-3 pr-3 text-right text-muted-foreground sm:table-cell">{formatUsdc(m.fund)}</td>
              <td className="py-3 text-right">
                <span className={cn("inline-flex items-center gap-1.5", m.state === "signed" ? "text-ok" : "text-muted-foreground")}>
                  {m.state === "signed" ? <CircleCheck className="size-4" aria-hidden /> : <CircleDashed className="size-4" aria-hidden />}
                  {m.state === "signed" ? "Firmó" : "Pendiente"}
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
