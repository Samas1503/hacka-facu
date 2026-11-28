import { describe, expect, it } from "vitest";
import { randomBytes } from "node:crypto";

import { CryptoService } from "./crypto.service";

const KEY = randomBytes(32).toString("base64");

describe("CryptoService", () => {
  it("encrypt/decrypt roundtrip", () => {
    const crypto = new CryptoService(KEY);
    const plaintext = new TextEncoder().encode("%PDF-contenido-secreto");
    const enc = crypto.encrypt(plaintext);
    expect(enc.ciphertext).not.toEqual(plaintext);
    expect(Buffer.from(enc.iv, "base64").length).toBe(12);
    expect(crypto.decrypt(enc)).toEqual(plaintext);
  });

  it("falla si el authTag está alterado", () => {
    const crypto = new CryptoService(KEY);
    const enc = crypto.encrypt(new Uint8Array([1, 2, 3]));
    const tag = Buffer.from(enc.authTag, "base64");
    tag[0] ^= 0xff;
    expect(() =>
      crypto.decrypt({ ...enc, authTag: tag.toString("base64") }),
    ).toThrowError();
  });

  it("falla con una clave que no es de 32 bytes", () => {
    expect(() => new CryptoService("corta")).toThrowError(/32 bytes/);
  });
});
