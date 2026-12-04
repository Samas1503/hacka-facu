import { CircleCheck, CircleDashed } from "lucide-react";
import { OnchainLink } from "@/components/brand/onchain-link";
import { bpsToPct, formatUsdc, memberColor } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { DemoConsortium } from "@consorcios/shared/mocks/demo";

export type MemberRow = DemoConsortium["members"][number] & { tx?: string };

/** Socios del consorcio: participación, aporte al Fondo Común y si ya firmaron. */
export function MembersTable({
  members,
  youRoleId,
}: {
  members: MemberRow[];
  /** rol demo activo: marca su fila con "vos". */
  youRoleId?: string;
}) {
  const showTx = members.some((m) => m.tx);
  return (
    <table className="w-full text-sm">
      <thead>
        <tr className="text-left text-[10px] font-medium tracking-[0.08em] text-muted-foreground uppercase">
          <th className="pb-3 font-medium">Socio</th>
          <th className="pb-3 text-right font-medium">Part.</th>
          <th className="hidden pb-3 text-right font-medium sm:table-cell">
            Aporte
          </th>
          <th className="pb-3 text-right font-medium">Firma</th>
          {showTx && <th className="pb-3 text-right font-medium">Tx</th>}
        </tr>
      </thead>
      <tbody className="divide-y divide-border">
        {members.map((m, i) => (
          <tr key={m.name}>
            <td className="py-3 pr-3">
              <div className="flex items-center gap-2.5">
                <span
                  className="size-2 shrink-0 rounded-full"
                  style={{ background: memberColor(i) }}
                  aria-hidden
                />
                <div className="flex min-w-0 flex-col">
                  <span className="truncate">
                    {m.name}
                    {m.roleId === youRoleId && (
                      <span className="ml-1.5 rounded bg-gold/12 px-1.5 py-0.5 text-[10px] font-medium text-gold">
                        vos
                      </span>
                    )}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {m.city}
                    {m.isLocal && <span className="text-gold"> · local</span>}
                  </span>
                </div>
              </div>
            </td>
            <td className="py-3 pr-3 text-right text-muted-foreground">
              {bpsToPct(m.bps)}
            </td>
            <td className="hidden py-3 pr-3 text-right text-muted-foreground sm:table-cell">
              {formatUsdc(m.fund)}
            </td>
            <td className="py-3 text-right">
              <span
                className={cn(
                  "inline-flex items-center gap-1.5",
                  m.state === "signed" ? "text-foreground" : "text-gold",
                )}
              >
                {m.state === "signed" ? (
                  <CircleCheck className="size-4" aria-hidden />
                ) : (
                  <CircleDashed
                    className="size-4 motion-safe:animate-[breathe_2.4s_ease-in-out_infinite]"
                    aria-hidden
                  />
                )}
                {m.state === "signed" ? "Firmó" : "Pendiente"}
              </span>
            </td>
            {showTx && (
              <td className="py-3 pl-3 text-right">
                {m.tx ? (
                  <OnchainLink kind="tx" value={m.tx} />
                ) : (
                  <span className="text-xs text-muted-foreground">—</span>
                )}
              </td>
            )}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
