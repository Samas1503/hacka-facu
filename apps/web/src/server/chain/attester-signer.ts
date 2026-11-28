import "server-only";
import { createHash } from "node:crypto";

import { fakeBase58 } from "@/server/chain/fake";
import { AppError } from "@/server/errors";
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

/**
 * Firmante real (solo Devnet) con la keypair de `ATTESTER_SECRET_KEY` (base58).
 * TODO(chain): implementar con el cliente de `packages/solana-client` cuando exista
 * (cargar keypair, armar la tx con blockhash reciente, firmar, enviar y confirmar).
 * P2: Solana Keychain (KMS). No se usa todavía: el container devuelve el fake.
 */
export class SolanaAttesterSigner implements AttesterSigner {
  constructor(
    private readonly secretKey: () => string | undefined = () =>
      process.env.ATTESTER_SECRET_KEY,
  ) {}

  publicKey(): string {
    this.requireKey();
    // TODO(chain): derivar la pubkey de la keypair.
    throw new AppError("INTERNAL", "AttesterSigner real no implementado");
  }

  async signAndSend(instructions: unknown[]): Promise<string> {
    void instructions;
    this.requireKey();
    // TODO(chain): firmar y enviar contra el RPC (SOLANA_RPC_URL).
    throw new AppError("INTERNAL", "AttesterSigner real no implementado");
  }

  private requireKey(): string {
    const key = this.secretKey();
    if (!key) {
      throw new AppError("INTERNAL", "ATTESTER_SECRET_KEY no configurada");
    }
    return key;
  }
}
