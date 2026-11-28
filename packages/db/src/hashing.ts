// Hashing local — fórmula de apps/web/src/shared/hashing.ts (no importar desde apps).
// cuitCommitment = sha256(CUIT_PEPPER ‖ cuitSoloDígitos).

const utf8 = new TextEncoder();

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  return bytes.buffer.slice(
    bytes.byteOffset,
    bytes.byteOffset + bytes.byteLength,
  ) as ArrayBuffer;
}

function concatBytes(...parts: Uint8Array[]): Uint8Array {
  const total = parts.reduce((n, p) => n + p.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const p of parts) {
    out.set(p, offset);
    offset += p.length;
  }
  return out;
}

export async function sha256(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", toArrayBuffer(bytes));
  return toHex(new Uint8Array(digest));
}

/** sha256(CUIT_PEPPER ‖ cuitSoloDígitos). */
export async function cuitCommitment(pepper: string, cuit: string): Promise<string> {
  const digits = cuit.replace(/\D/g, "");
  if (digits.length !== 11) {
    throw new Error("cuitCommitment: el CUIT debe tener 11 dígitos");
  }
  return sha256(concatBytes(utf8.encode(pepper), utf8.encode(digits)));
}
