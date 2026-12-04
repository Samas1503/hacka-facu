// Sign-In-With-Solana: mensaje exacto de docs/architecture/backend/seguridad.md §2.
// El texto se verifica byte a byte en la firma ed25519; no cambiar el formato.

export interface SiwsMessageInput {
  wallet: string; // base58
  appUrl: string; // NEXT_PUBLIC_APP_URL
  nonce: string;
  issuedAt: string; // ISO 8601
  chain?: "solana:devnet";
}

export function buildSiwsMessage({
  wallet,
  appUrl,
  nonce,
  issuedAt,
  chain = "solana:devnet",
}: SiwsMessageInput): string {
  return [
    "hacka-facu quiere que inicies sesión con tu cuenta de Solana:",
    wallet,
    "",
    `URI: ${appUrl}`,
    `Chain: ${chain}`,
    `Nonce: ${nonce}`,
    `Issued At: ${issuedAt}`,
  ].join("\n");
}
