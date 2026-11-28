import { FlaskConical } from "lucide-react";

export function DemoBanner() {
  return (
    <div className="flex items-center justify-center gap-2 border-b border-border px-4 py-1.5 text-center text-xs text-muted-foreground">
      <FlaskConical className="size-3.5 shrink-0" aria-hidden />
      Demo en Solana Devnet con datos sintéticos. El pago de la minera en USDC
      es simulado.
    </div>
  );
}
