import "server-only";

import {
  address,
  getBase58Encoder,
  getPublicKeyFromAddress,
  getUtf8Encoder,
  signatureBytes,
  verifySignature,
} from "@solana/kit";

export interface SiwsVerifyInput {
  wallet: string; // base58
  message: string; // texto exacto de buildSiwsMessage
  signatureBase58: string;
}

/** Verifica la firma ed25519 del mensaje SIWS contra la wallet. */
export async function verifySiwsSignature({
  wallet,
  message,
  signatureBase58,
}: SiwsVerifyInput): Promise<boolean> {
  try {
    const publicKey = await getPublicKeyFromAddress(address(wallet));
    const signature = signatureBytes(
      getBase58Encoder().encode(signatureBase58),
    );
    const messageBytes = getUtf8Encoder().encode(message);
    return await verifySignature(publicKey, signature, messageBytes);
  } catch {
    return false;
  }
}
