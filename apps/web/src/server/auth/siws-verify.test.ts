import { describe, expect, it } from "vitest";
import {
  generateKeyPairSigner,
  getBase58Decoder,
  getUtf8Encoder,
  signBytes,
} from "@solana/kit";

import { verifySiwsSignature } from "./siws-verify";

async function signedFixture() {
  const signer = await generateKeyPairSigner();
  const message = "hacka-facu test message";
  const messageBytes = getUtf8Encoder().encode(message);
  const signature = await signBytes(signer.keyPair.privateKey, messageBytes);
  return {
    wallet: signer.address as string,
    message,
    signatureBase58: getBase58Decoder().decode(signature),
  };
}

describe("verifySiwsSignature", () => {
  it("verdadero para una firma válida", async () => {
    expect(await verifySiwsSignature(await signedFixture())).toBe(true);
  });

  it("falso si la firma es de otro mensaje", async () => {
    const fixture = await signedFixture();
    fixture.message = "otro mensaje";
    expect(await verifySiwsSignature(fixture)).toBe(false);
  });

  it("falso si la wallet no es la que firmó", async () => {
    const fixture = await signedFixture();
    const other = await generateKeyPairSigner();
    fixture.wallet = other.address as string;
    expect(await verifySiwsSignature(fixture)).toBe(false);
  });

  it("falso para entrada malformada", async () => {
    const fixture = await signedFixture();
    expect(
      await verifySiwsSignature({ ...fixture, signatureBase58: "!!!" }),
    ).toBe(false);
    expect(
      await verifySiwsSignature({ ...fixture, wallet: "no-es-una-wallet" }),
    ).toBe(false);
  });
});
