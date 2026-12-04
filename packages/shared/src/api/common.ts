import { z } from "zod";

/** Pubkey Solana: base58, 32–44 caracteres. */
export const Address = z
  .string()
  .min(32)
  .max(44)
  .regex(/^[1-9A-HJ-NP-Za-km-z]+$/, "Debe ser base58");

/** SHA-256 en hex (64 chars). */
export const Hash = z
  .string()
  .length(64)
  .regex(/^[0-9a-fA-F]+$/, "Debe ser hex de 64 chars");

/** Monto USDC en unidades mínimas (6 decimales), como string decimal. */
export const UsdcAmount = z
  .string()
  .regex(/^[0-9]+$/, "Monto USDC como string de dígitos");

/** Fecha ISO-8601. */
export const IsoDate = z.string().datetime({ offset: true });

/** CUIT enmascarado en respuestas públicas: `30-XXXXXXXX-9`. */
export const MaskedCuit = z
  .string()
  .regex(/^\d{2}-X{8}-\d$/, "CUIT enmascarado esperado (NN-XXXXXXXX-N)");

export const Uuid = z.string().uuid();

export const PaginationQuery = z.object({
  cursor: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
});

export const ApiErrorSchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
    details: z.unknown().optional(),
  }),
});

export type Address = z.infer<typeof Address>;
export type Hash = z.infer<typeof Hash>;
export type UsdcAmount = z.infer<typeof UsdcAmount>;
export type IsoDate = z.infer<typeof IsoDate>;
export type MaskedCuit = z.infer<typeof MaskedCuit>;
export type Uuid = z.infer<typeof Uuid>;
export type ApiError = z.infer<typeof ApiErrorSchema>;
