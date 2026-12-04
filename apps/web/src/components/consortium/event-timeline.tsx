import { OnchainLink } from "@/components/brand/onchain-link";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { ConsortiumEvent } from "@consorcios/shared/mocks/consorcios";

/** Línea de tiempo de los eventos on-chain del consorcio, el más nuevo arriba. */
export function EventTimeline({ events }: { events: ConsortiumEvent[] }) {
  const ordered = [...events].reverse();
  return (
    <ol className="flex flex-col">
      {ordered.map((e, i) => (
        <li key={`${e.tx}-${i}`} className="relative flex gap-4 pb-6 last:pb-0">
          {i < ordered.length - 1 && (
            <span
              className="absolute top-5 left-[5px] h-full w-px bg-track"
              aria-hidden
            />
          )}
          <span
            className={cn(
              "relative mt-1.5 size-[11px] shrink-0 rounded-full border-2",
              i === 0
                ? "border-gold bg-gold/30 motion-safe:animate-[soft-ping_2.4s_ease-out_2]"
                : "border-muted-foreground/40 bg-track",
            )}
            aria-hidden
          />
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3">
              <span className="text-sm font-medium">{e.label}</span>
              <span className="text-xs whitespace-nowrap text-muted-foreground">
                {formatDateTime(e.at)}
              </span>
            </div>
            {e.detail && (
              <p className="text-xs text-muted-foreground">{e.detail}</p>
            )}
            <OnchainLink kind="tx" value={e.tx} />
          </div>
        </li>
      ))}
    </ol>
  );
}
