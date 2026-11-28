import "server-only";

import { Buffer } from "node:buffer";
import { del, get, put } from "@vercel/blob";

// Blob privado con rutas UUID (seguridad.md §4): sin nombres originales ni PII.
export class StorageService {
  async putPrivate(
    path: string,
    bytes: Uint8Array,
    contentType: string,
  ): Promise<void> {
    await put(path, Buffer.from(bytes), {
      access: "private",
      contentType,
    });
  }

  async get(path: string): Promise<Uint8Array> {
    const result = await get(path, { access: "private" });
    if (!result || result.statusCode !== 200) {
      throw new Error("Documento no encontrado en el store");
    }
    const chunks: Uint8Array[] = [];
    const reader = result.stream.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
    }
    const total = chunks.reduce((n, c) => n + c.length, 0);
    const out = new Uint8Array(total);
    let offset = 0;
    for (const c of chunks) {
      out.set(c, offset);
      offset += c.length;
    }
    return out;
  }

  async delete(path: string): Promise<void> {
    await del(path);
  }
}

/** docs/{companyId}/{uuid}.bin — sin PII en la ruta. */
export function docPath(companyId: string): string {
  return `docs/${companyId}/${crypto.randomUUID()}.bin`;
}
