import { OnchainLink } from "@/components/brand/onchain-link";
import { bpsToPct, formatUsdc, memberColor } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { CobroPayment, cobrosConsortium } from "@/shared/mocks/cobros";

const dateFmt = new Intl.DateTimeFormat("es-AR", {
  day: "2-digit",
  month: "short",
});

/** Detalle por certificado: monto, comisión, reserva y reparto por socio con link a la tx. */
export function PaymentsTable({
  payments,
  members,
  meRoleId,
}: {
  payments: CobroPayment[];
  members: typeof cobrosConsortium.members;
  meRoleId?: string;
}) {
  const rows = [...payments].reverse(); // más reciente primero
  return (
    <div className="-mx-1 overflow-x-auto px-1">
      <table className="w-full min-w-2xl text-sm">
        <thead>
          <tr className="text-left text-[10px] font-medium tracking-[0.08em] text-muted-foreground uppercase">
            <th className="pb-3 pr-4 font-medium">Certificado</th>
            <th className="pb-3 pr-4 text-right font-medium">Monto</th>
            <th className="pb-3 pr-4 text-right font-medium">Comisión</th>
            <th className="hidden pb-3 pr-4 text-right font-medium sm:table-cell">
              Reserva
            </th>
            {members.map((m, i) => (
              <th
                key={m.roleId}
                className={cn(
                  "pb-3 pr-4 text-right font-medium last:pr-0",
                  meRoleId === m.roleId && "text-foreground",
                )}
              >
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className="size-1.5 rounded-full"
                    style={{ background: memberColor(i) }}
                    aria-hidden
                  />
                  {m.short} {bpsToPct(m.bps)}
                </span>
              </th>
            ))}
            <th className="pb-3 text-right font-medium">Tx</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {rows.map((p) => (
            <tr key={p.id} className="align-baseline">
              <td className="py-3 pr-4">
                <div className="flex flex-col">
                  <span className="font-medium">{p.label}</span>
                  <span className="text-xs whitespace-nowrap text-muted-foreground">
                    {p.reference} · {dateFmt.format(new Date(p.confirmedAt))}
                  </span>
                </div>
              </td>
              <td className="py-3 pr-4 text-right whitespace-nowrap">
                {formatUsdc(p.amount)}
              </td>
              <td className="py-3 pr-4 text-right whitespace-nowrap text-muted-foreground">
                {formatUsdc(p.fee, true)}
              </td>
              <td className="hidden py-3 pr-4 text-right whitespace-nowrap text-muted-foreground sm:table-cell">
                {formatUsdc(p.reserve, true)}
              </td>
              {p.shares.map((s, i) => (
                <td
                  key={members[i].roleId}
                  className={cn(
                    "py-3 pr-4 text-right whitespace-nowrap last:pr-0",
                    meRoleId === members[i].roleId
                      ? "font-medium text-foreground"
                      : "text-muted-foreground",
                  )}
                >
                  {formatUsdc(s, true)}
                  {meRoleId === members[i].roleId && (
                    <span className="sr-only">(tu parte)</span>
                  )}
                </td>
              ))}
              <td className="py-3 text-right">
                <OnchainLink kind="tx" value={p.txSignature} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
