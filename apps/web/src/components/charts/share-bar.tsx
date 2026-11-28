import { bpsToPct, memberColor } from "@/lib/format";

export type ShareMember = { name: string; bps: number; isLocal?: boolean };

/** Participación de cada socio: barra segmentada con 2px de gap + leyenda con nombre y %. */
export function ShareBar({ members }: { members: ShareMember[] }) {
  return (
    <div className="flex flex-col gap-3">
      <div
        className="flex h-3 gap-0.5 overflow-hidden rounded-full"
        role="img"
        aria-label={members
          .map((m) => `${m.name} ${bpsToPct(m.bps)}`)
          .join(", ")}
      >
        {members.map((m, i) => (
          <div
            key={m.name}
            title={`${m.name}: ${bpsToPct(m.bps)}`}
            className="h-full transition-[flex-grow] duration-500 hover:brightness-125"
            style={{
              flexGrow: m.bps,
              flexBasis: 0,
              background: memberColor(i),
            }}
          />
        ))}
      </div>
      <ul className="flex flex-col gap-1.5 text-sm">
        {members.map((m, i) => (
          <li key={m.name} className="flex items-center gap-2">
            <span
              className="size-2.5 shrink-0 rounded-full"
              style={{ background: memberColor(i) }}
              aria-hidden
            />
            <span className="truncate">{m.name}</span>
            {m.isLocal && (
              <span className="rounded bg-ok/15 px-1.5 text-[10px] font-medium text-ok">
                LOCAL
              </span>
            )}
            <span className="tabular ml-auto font-mono text-muted-foreground">
              {bpsToPct(m.bps)}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
