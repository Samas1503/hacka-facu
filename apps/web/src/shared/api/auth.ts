import { z } from "zod";
import { USER_ROLE } from "@/shared/domain";
import { Address, IsoDate, Uuid } from "./common";

// GET /api/auth/nonce?wallet=
export const AuthNonceQuery = z.object({
  wallet: Address,
});
export type AuthNonceQuery = z.infer<typeof AuthNonceQuery>;

export const AuthNonceResponse = z.object({
  nonce: z.string().min(1),
  message: z.string().min(1),
  expiresAt: IsoDate,
});
export type AuthNonceResponse = z.infer<typeof AuthNonceResponse>;

// POST /api/auth/verify
export const AuthVerifyRequest = z.object({
  wallet: Address,
  signature: z.string().min(1), // base58
  nonce: z.string().min(1),
  issuedAt: IsoDate, // va dentro del mensaje SIWS firmado
});
export type AuthVerifyRequest = z.infer<typeof AuthVerifyRequest>;

export const AuthVerifyResponse = z.object({
  userId: Uuid,
  wallet: Address,
  role: z.enum(USER_ROLE),
});
export type AuthVerifyResponse = z.infer<typeof AuthVerifyResponse>;

// POST /api/auth/logout
export const AuthLogoutResponse = z.object({
  ok: z.literal(true),
});
export type AuthLogoutResponse = z.infer<typeof AuthLogoutResponse>;

// GET /api/me
export const MeCompanySummary = z.object({
  id: Uuid,
  legalName: z.string(),
  role: z.enum(["owner", "member"]),
  status: z.string(),
});

export const MeResponse = z.object({
  userId: Uuid,
  wallet: Address,
  role: z.enum(USER_ROLE),
  displayName: z.string().nullable(),
  isDemoMinera: z.boolean(),
  companies: z.array(MeCompanySummary),
});
export type MeResponse = z.infer<typeof MeResponse>;
