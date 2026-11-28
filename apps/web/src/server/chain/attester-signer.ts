import "server-only";
import { createHash } from "node:crypto";

import { fakeBase58 } from "@/server/chain/fake";
import type { AttesterSigner } from "@/server/ports/attester-signer";

/** Destino opcional de las tx "enviadas" (FakeChain.submit). */
export interface FakeTxSink {
  submit(signature: string, signer: string, instructions: unknown[]): void;
}

export const FAKE_ATTESTER_PUBKEY = "FakeAttester111111111111111111111111111";

function stableJson(value: unknown): string {
  return JSON.stringify(value, (_k, v: unknown) => {
    if (typeof v === "bigint") return v.toString();
    if (v instanceof Uint8Array) return Buffer.from(v).toString("hex");
    return v;
  });
}

/**
 * Firma simulada determinística para dev/tests: la signature es
 * base58(sha512(pubkey ‖ n ‖ instrucciones)) — 64 bytes como una firma ed25519.
 * Si se le pasa un sink (FakeChain), registra la tx para que `verify` la encuentre.
 */
export class FakeAttesterSigner implements AttesterSigner {
  private counter = 0;

  constructor(
    private readonly sink?: FakeTxSink,
    private readonly pubkey: string = FAKE_ATTESTER_PUBKEY,
  ) {}

  publicKey(): string {
    return this.pubkey;
  }

  async signAndSend(instructions: unknown[]): Promise<string> {
    this.counter += 1;
    const signature = fakeBase58(
      createHash("sha512")
        .update(this.pubkey)
        .update(String(this.counter))
        .update(stableJson(instructions))
        .digest(),
    );
    this.sink?.submit(signature, this.pubkey, instructions);
    return signature;
  }
}

export { SolanaAttesterSigner, parseAttesterSecretKey } from "./solana-attester-signer";
