import { z } from "zod";
import { IsoDate, UsdcAmount, Uuid } from "./common";

// GET /api/consortia/:id/yield (arquitectura.md §3.7) — rendimiento SIMULADO.
export const ConsortiumYieldParams = z.object({ id: Uuid });
export type ConsortiumYieldParams = z.infer<typeof ConsortiumYieldParams>;

export const ConsortiumYieldResponse = z.object({
  /** Fondo Común en unidades mínimas USDC. */
  principal: UsdcAmount,
  apyBps: z.number().int().min(0),
  /** Rendimiento estimado acumulado en unidades mínimas USDC. */
  accrued: UsdcAmount,
  /** Desde cuándo rinde (momento del Sealed); null antes de sellar. */
  since: IsoDate.nullable(),
  /** Siempre true: no hay yield real (roadmap: protocolo auditado, ej. Kamino). */
  simulated: z.literal(true),
});
export type ConsortiumYieldResponse = z.infer<typeof ConsortiumYieldResponse>;
