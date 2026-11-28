import { ExternalLink } from "lucide-react";
import { shortHash } from "@/lib/format";

/** Link a Solscan en Devnet. `kind` = account | tx. */
export function OnchainLink({ value, kind = "account", children }: { value: string; kind?: "account" | "tx"; children?: React.ReactNode }) {
  return (
    <a
      href={`https://solscan.io/${kind}/${value}?cluster=devnet`}
      target="_blank"
      rel="noreferrer"
      className="inline-flex items-center gap-1 font-mono text-xs text-action hover:underline"
    >
      {children ?? shortHash(value, 4)}
      <ExternalLink className="size-3" aria-hidden />
    </a>
  );
}
