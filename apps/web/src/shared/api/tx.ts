import { z } from "zod";
import { TX_KIND } from "@/shared/domain";
import { Address, IsoDate, Uuid } from "./common";

// POST /api/tx/confirm
export const ConfirmTxRequest = z.object({
  signature: z.string().min(1),
  kind: z.enum(TX_KIND),
  entityId: Uuid,
});
export type ConfirmTxRequest = z.infer<typeof ConfirmTxRequest>;

export const ConfirmTxResponse = z.object({
  signature: z.string().min(1),
  kind: z.enum(TX_KIND),
  entityId: Uuid,
  status: z.enum(["CONFIRMED", "ALREADY_CONFIRMED", "MISMATCH"]),
  slot: z.string(), // bigint as string
  blockTime: IsoDate.nullable(),
  accounts: z.record(z.string(), Address).optional(),
});
export type ConfirmTxResponse = z.infer<typeof ConfirmTxResponse>;
