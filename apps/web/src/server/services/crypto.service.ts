import "server-only";

import {
  createCipheriv,
  createDecipheriv,
  randomBytes,
} from "node:crypto";
import { getServerEnv } from "@/server/env";

const IV_LENGTH = 12;
const KEY_LENGTH = 32;

export interface EncryptedDoc {
  ciphertext: Uint8Array;
  iv: string; // base64, 12 bytes
  authTag: string; // base64
}

// AES-256-GCM para los documentos en Blob (seguridad.md §4).
// Interfaz preparada para clave por empresa (P2): se puede inyectar otra clave.
export class CryptoService {
  private readonly key: Buffer;

  constructor(keyBase64?: string) {
    const encoded = keyBase64 ?? getServerEnv().DOC_ENCRYPTION_KEY;
    if (!encoded) {
      throw new Error("DOC_ENCRYPTION_KEY no configurada");
    }
    const key = Buffer.from(encoded, "base64");
    if (key.length !== KEY_LENGTH) {
      throw new Error(
        `DOC_ENCRYPTION_KEY inválida: debe ser base64 de ${KEY_LENGTH} bytes`,
      );
    }
    this.key = key;
  }

  encrypt(buf: Uint8Array): EncryptedDoc {
    const iv = randomBytes(IV_LENGTH);
    const cipher = createCipheriv("aes-256-gcm", this.key, iv);
    const ciphertext = Buffer.concat([cipher.update(buf), cipher.final()]);
    return {
      ciphertext: new Uint8Array(ciphertext),
      iv: iv.toString("base64"),
      authTag: cipher.getAuthTag().toString("base64"),
    };
  }

  decrypt({ ciphertext, iv, authTag }: EncryptedDoc): Uint8Array {
    const decipher = createDecipheriv(
      "aes-256-gcm",
      this.key,
      Buffer.from(iv, "base64"),
    );
    decipher.setAuthTag(Buffer.from(authTag, "base64"));
    return new Uint8Array(
      Buffer.concat([decipher.update(ciphertext), decipher.final()]),
    );
  }
}
