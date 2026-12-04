// Enums de dominio (fuente única). Sin dependencias: lo importan la BD, el backend y el front.
// Ver docs/architecture/backend/base-de-datos.md §3.
export const USER_ROLE = ["user", "attester"] as const;
export const COMPANY_STATUS = ["UNCLAIMED", "PENDING_VERIFICATION", "VERIFIED", "REJECTED", "REVOKED", "EXPIRED"] as const;
export const DOC_TYPE = ["AFIP_LIBRE_DEUDA", "ART", "REG_290", "ISO", "ESTATUTO", "SEGURO", "FLOTA", "OTRO"] as const;
export const DOC_REVIEW = ["PENDING", "APPROVED", "REJECTED"] as const;
export const ATTESTATION_STATUS = ["ACTIVE", "REVOKED", "EXPIRED", "SUPERSEDED"] as const;
export const CONSORTIUM_STATUS = ["DRAFT", "OPEN", "SEALED", "AWARDED", "LOST", "REFUNDED", "CLOSED"] as const;
export const PAYMENT_STATUS = ["PREPARED", "CONFIRMED", "FAILED"] as const;
export const TX_KIND = [
  "ATTEST", "REFRESH_ATTEST", "REVOKE_ATTEST", "CREATE_CONSORTIUM", "SIGN_AND_FUND", "WITHDRAW",
  "REFUND_EXPIRED", "SET_OUTCOME", "RELEASE_FUND", "DISTRIBUTE_PAYMENT", "PAY_EXPENSE", "FAUCET",
] as const;

export type UserRole = (typeof USER_ROLE)[number];
export type CompanyStatus = (typeof COMPANY_STATUS)[number];
export type DocType = (typeof DOC_TYPE)[number];
export type DocReview = (typeof DOC_REVIEW)[number];
export type AttestationStatus = (typeof ATTESTATION_STATUS)[number];
export type ConsortiumStatus = (typeof CONSORTIUM_STATUS)[number];
export type PaymentStatus = (typeof PAYMENT_STATUS)[number];
export type TxKind = (typeof TX_KIND)[number];

export const REQUIRED_LOCAL_BPS = 3000;
export const MAX_MEMBERS = 8;
export const USDC_DECIMALS = 6;
