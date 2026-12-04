// Hashing y commitments — docs/architecture/backend/seguridad.md §5.
// Isomorfo: Web Crypto (crypto.subtle) anda en Node 24 y en el navegador.
// Todo devuelve hex de 64 caracteres (32 bytes SHA-256).

const utf8 = new TextEncoder();

export function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

export function fromHex(hex: string): Uint8Array {
  if (!/^[0-9a-fA-F]*$/.test(hex) || hex.length % 2 !== 0) {
    throw new Error("hex inválido");
  }
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i++) {
    bytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return bytes;
}

export async function sha256(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", toArrayBuffer(bytes));
  return toHex(new Uint8Array(digest));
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

/** sha256(pdfBytes) — huella del documento en claro. */
export const fileSha256 = sha256;

/** sha256(salt(16B) ‖ fileSha256) — evita adivinar el hash de docs estándar. */
export async function saltedHash(
  salt16: Uint8Array,
  fileSha256Hex: string,
): Promise<string> {
  if (salt16.length !== 16) {
    throw new Error("salt debe tener 16 bytes");
  }
  const fileBytes = fromHex(fileSha256Hex);
  if (fileBytes.length !== 32) {
    throw new Error("fileSha256 debe ser un hash de 32 bytes (hex de 64)");
  }
  return sha256(concatBytes(salt16, fileBytes));
}

export interface RootHashDoc {
  docType: string;
  id: string;
  saltedHash: string; // hex de 64
}

/**
 * sha256(concat(saltedHash_i)) sobre los docs vigentes y aprobados,
 * ordenados por docType ASC y después id ASC. Lista vacía → error.
 */
export async function rootHash(docs: RootHashDoc[]): Promise<string> {
  if (docs.length === 0) {
    throw new Error("rootHash: se necesita al menos un documento");
  }
  // Comparación por code units (no localeCompare): determinista en cualquier entorno.
  const cmp = (x: string, y: string) => (x < y ? -1 : x > y ? 1 : 0);
  const sorted = [...docs].sort(
    (a, b) => cmp(a.docType, b.docType) || cmp(a.id, b.id),
  );
  return sha256(
    concatBytes(...sorted.map((d) => fromHex(d.saltedHash))),
  );
}

/** sha256(CUIT_PEPPER ‖ cuitSoloDígitos). */
export async function cuitCommitment(
  pepper: string,
  cuit: string,
): Promise<string> {
  const digits = cuit.replace(/\D/g, "");
  if (digits.length !== 11) {
    throw new Error("cuitCommitment: el CUIT debe tener 11 dígitos");
  }
  return sha256(concatBytes(utf8.encode(pepper), utf8.encode(digits)));
}

/** sha256(pdfBytes del contrato aprobado). */
export const contractHash = sha256;

/** sha256(tenderId ‖ title). */
export async function tenderRefHash(
  tenderId: string,
  title: string,
): Promise<string> {
  return sha256(concatBytes(utf8.encode(tenderId), utf8.encode(title)));
}

/** sha256("CERT:" ‖ consortiumId ‖ ":" ‖ reference). */
export async function referenceHash(
  consortiumId: string,
  reference: string,
): Promise<string> {
  return sha256(utf8.encode(`CERT:${consortiumId}:${reference}`));
}
