// Enums compartidos front/back. Ver docs/specs/backend/base-de-datos.md §3.
export const CONSORTIUM_STATUS = ["DRAFT", "OPEN", "SEALED", "AWARDED", "LOST", "REFUNDED", "CLOSED"] as const;
export type ConsortiumStatus = (typeof CONSORTIUM_STATUS)[number];

export const REQUIRED_LOCAL_BPS = 3000;
