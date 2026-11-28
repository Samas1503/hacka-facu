import type { DocumentStorage } from "@/server/services/document.service";

/** StorageService falso (sin red): guarda los bytes en un Map. */
export class FakeStorage implements DocumentStorage {
  readonly blobs = new Map<string, { bytes: Uint8Array; contentType: string }>();

  async putPrivate(
    path: string,
    bytes: Uint8Array,
    contentType: string,
  ): Promise<void> {
    this.blobs.set(path, { bytes: new Uint8Array(bytes), contentType });
  }

  async get(path: string): Promise<Uint8Array> {
    const blob = this.blobs.get(path);
    if (!blob) throw new Error("Documento no encontrado en el store");
    return new Uint8Array(blob.bytes);
  }

  async delete(path: string): Promise<void> {
    this.blobs.delete(path);
  }
}

/** PDF mínimo sintético (magic bytes `%PDF-`). */
export function fakePdf(body = "contenido-confidencial-de-prueba"): Uint8Array {
  return new TextEncoder().encode(`%PDF-1.7\n${body}\n%%EOF\n`);
}

/** Busca `needle` dentro de `haystack`. */
export function containsBytes(haystack: Uint8Array, needle: Uint8Array): boolean {
  outer: for (let i = 0; i + needle.length <= haystack.length; i++) {
    for (let j = 0; j < needle.length; j++) {
      if (haystack[i + j] !== needle[j]) continue outer;
    }
    return true;
  }
  return false;
}

export const VALID_CUIT = "20123456786";
export const VALID_CUIT_2 = "23111222339";
export const WALLET = "9xQeWvG816bUx9EPjHmaT23yvVM2ZWbrrpZb9PusVFin";
