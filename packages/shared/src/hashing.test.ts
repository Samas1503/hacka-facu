import { describe, expect, it } from "vitest";

import {
  contractHash,
  cuitCommitment,
  fileSha256,
  fromHex,
  referenceHash,
  rootHash,
  saltedHash,
  sha256,
  tenderRefHash,
  toHex,
} from "./hashing";

const enc = (s: string) => new TextEncoder().encode(s);

// Vectores fijos calculados con sha256 de node:crypto.
describe("hashing", () => {
  it("sha256 / toHex / fromHex", async () => {
    expect(await sha256(enc(""))).toBe(
      "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
    );
    expect(toHex(fromHex("deadbeef"))).toBe("deadbeef");
    expect(() => fromHex("zz")).toThrowError();
  });

  it("fileSha256 = sha256(pdfBytes)", async () => {
    expect(await fileSha256(enc("%PDF-fake-doc-bytes"))).toBe(
      "d891231691c9f33494e93d50d6fef25d2a9f13a8b40045f91acb1d20fd2c4ed9",
    );
  });

  it("saltedHash = sha256(salt16 ‖ fileSha256)", async () => {
    const salt = new Uint8Array(16);
    expect(
      await saltedHash(
        salt,
        "d891231691c9f33494e93d50d6fef25d2a9f13a8b40045f91acb1d20fd2c4ed9",
      ),
    ).toBe(
      "d3d5be94570a635743a3c547112f6602a47bbf64dfc20a1899cf8859c55a5929",
    );
    await expect(
      saltedHash(new Uint8Array(8), "ab".repeat(32)),
    ).rejects.toThrowError(/16 bytes/);
  });

  it("rootHash ordena por docType ASC e id ASC", async () => {
    const docs = [
      { docType: "ART", id: "doc-2", saltedHash: "d48d4753c82aefc08500384c7bb03d7e8220c56e58c395ca31ea428be8498ae6" },
      { docType: "AFIP_LIBRE_DEUDA", id: "doc-1", saltedHash: "d1f11d6786f10c18cf161379e7c5b806ef9df64901f54afc72f89c5a68b3b36c" },
      { docType: "ART", id: "doc-0", saltedHash: "002e9b63a127a7e6cb1c019f4a55406d0a280b8868c53e650c9b0cd17b449e9e" },
    ];
    // Orden esperado: AFIP/doc-1, ART/doc-0, ART/doc-2.
    expect(await rootHash(docs)).toBe(
      "75d85686c9aa2df3f03905d5ede9e2e1503e3a1eeb806c97485eb0d8d8d0a07c",
    );
    await expect(rootHash([])).rejects.toThrowError();
  });

  it("cuitCommitment = sha256(pepper ‖ cuit dígitos)", async () => {
    expect(await cuitCommitment("pepper-test-1234", "20-12345678-6")).toBe(
      "5fdab4580b4a73d1ac98a1421ad28fafc02220662f87a7eb12990d12ee419f83",
    );
    await expect(cuitCommitment("p", "123")).rejects.toThrowError();
  });

  it("contractHash / tenderRefHash / referenceHash", async () => {
    expect(await contractHash(enc("%PDF-contract-signed"))).toBe(
      "a32e5ff2d849de7c818101ec1bdeaa127ffe176c162c4c697fb64adac8ec5c5d",
    );
    expect(await tenderRefHash("tender-abc", "Pliego Litio 2026")).toBe(
      "fc4ef87b7d15b2d8a7fdf854406fae4ad3b2c3be705d62ac6e0621e21e9b4adf",
    );
    expect(await referenceHash("consortium-xyz", "CERT-0042")).toBe(
      "9ebfb2f2f552664165ed9d64e0fc6f107a1f3bc85ba79cbf4b434bbfb90563aa",
    );
  });
});
