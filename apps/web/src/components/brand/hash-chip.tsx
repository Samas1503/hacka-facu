"use client";

import { Check, Copy } from "lucide-react";
import { useState } from "react";
import { shortHash } from "@/lib/format";

export function HashChip({ value, label }: { value: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        await navigator.clipboard.writeText(value);
        setCopied(true);
        setTimeout(() => setCopied(false), 1200);
      }}
      title={value}
      aria-label={`Copiar ${label ?? "hash"} ${value}`}
      className="inline-flex items-center gap-1.5 rounded-md bg-muted px-2 py-0.5 font-mono text-xs text-muted-foreground transition-colors hover:text-foreground"
    >
      {label && <span className="font-sans">{label}</span>}
      {shortHash(value, 6)}
      {copied ? (
        <Check className="size-3 text-ok" aria-hidden />
      ) : (
        <Copy className="size-3" aria-hidden />
      )}
    </button>
  );
}
