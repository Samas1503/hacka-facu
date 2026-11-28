import { CircleCheck, CircleDashed } from "lucide-react";
import { bpsToPct, formatUsdc, memberColor } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { DemoConsortium } from "@/shared/mocks/demo";

/** Socios del consorcio: participación, aporte al Fondo Común y si ya firmaron. */
export function MembersTable({
  members,
}: {
  members: DemoConsortium["members"];
}) {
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
                  <span className="truncate">{m.name}</span>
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
          </tr>
        ))}
      </tbody>
    </table>
  );
}
