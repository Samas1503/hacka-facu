import "server-only";

import {
  appendTransactionMessageInstructions,
  createKeyPairSignerFromBytes,
  createTransactionMessage,
  getBase58Decoder,
  getBase58Encoder,
  getBase64EncodedWireTransaction,
  getSignatureFromTransaction,
  pipe,
  setTransactionMessageFeePayerSigner,
  setTransactionMessageLifetimeUsingBlockhash,
  signTransactionMessageWithSigners,
  type Instruction,
  type KeyPairSigner,
  type Signature,
} from "@solana/kit";

import { AppError } from "@/server/errors";
import type { AttesterSigner } from "@/server/ports/attester-signer";
import type { SolanaRpcClient } from "./rpc";

const CONFIRMATION_TIMEOUT_MS = 60_000;
const CONFIRMATION_POLL_INTERVAL_MS = 1_200;

type SignatureConfirmationOptions = {
  timeoutMs?: number;
  pollIntervalMs?: number;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
};

/**
 * Decodifica `ATTESTER_SECRET_KEY` sin incluir jamás su contenido en errores/logs.
 * Formatos aceptados: base58 del keypair de 64 bytes (Solana CLI) o JSON array
 * `[n,n,...]` con esos mismos 64 bytes. En ese layout los bytes 32..63 son la pubkey.
 */
export function parseAttesterSecretKey(secret: string): Uint8Array {
  const trimmed = secret.trim();
  try {
    const bytes = trimmed.startsWith("[")
      ? Uint8Array.from(JSON.parse(trimmed) as number[])
      : Uint8Array.from(getBase58Encoder().encode(trimmed));
    if (bytes.length !== 64 || bytes.some((b) => !Number.isInteger(b) || b < 0 || b > 255)) {
      throw new Error("bad length");
    }
    return bytes;
  } catch {
    throw new AppError(
      "INTERNAL",
      "ATTESTER_SECRET_KEY inválida: se espera keypair de 64 bytes en base58 o JSON array",
    );
  }
}

function attesterPublicKeyBytes(secretKey: Uint8Array): Uint8Array {
  return secretKey.slice(32, 64);
}

function withTransactionSigner(ix: Instruction, signer: KeyPairSigner): Instruction {
  if (!ix.accounts) return ix;
  let changed = false;
  const accounts = ix.accounts.map((account) => {
    if (account.address === signer.address && "signer" in account) {
      changed = true;
      return Object.freeze({ ...account, signer });
    }
    return account;
  });
  return changed ? Object.freeze({ ...ix, accounts }) : ix;
}

/** Firmante real del attester. Es el único módulo que materializa la secret key. */
export class SolanaAttesterSigner implements AttesterSigner {
  private signerPromise?: Promise<KeyPairSigner>;

  constructor(
    private readonly rpc: SolanaRpcClient,
    private readonly secretKey: () => string | undefined,
    private readonly confirmation: SignatureConfirmationOptions = {},
  ) {}

  publicKey(): string {
    const secret = this.secretKey();
    if (!secret) {
      throw new AppError(
        "INTERNAL",
        "ATTESTER_SECRET_KEY es requerida cuando CHAIN_ADAPTER=solana",
      );
    }
    return getBase58Decoder().decode(attesterPublicKeyBytes(parseAttesterSecretKey(secret)));
  }

  async signAndSend(instructions: unknown[]): Promise<string> {
    if (instructions.length === 0) {
      throw new AppError("VALIDATION", "No hay instrucciones para firmar");
    }
    const signer = await this.signer();
    const builtInstructions = instructions as Instruction[];
    for (const ix of builtInstructions) {
      const first = ix.accounts?.[0];
      if (first && "address" in first && first.address !== signer.address) {
        throw new AppError("CHAIN_MISMATCH", "La instrucción no es del attester configurado", 422, {
          expectedAttester: signer.address,
          instructionAttester: first.address,
        });
      }
    }
    // SolanaTxBuilder no puede materializar la secret key (ese es el límite de
    // responsabilidad de este módulo) y por eso construye la cuenta attester con
    // un noop signer. Antes de componer la transacción reemplazamos ese noop por
    // la misma instancia de KeyPairSigner usada como fee payer: Kit exige una
    // única instancia signer por address dentro de una transacción.
    const typedInstructions = builtInstructions.map((ix) =>
      withTransactionSigner(ix, signer),
    );

    const { value: latestBlockhash } = await this.rpc.read((rpc) =>
      rpc.getLatestBlockhash({ commitment: "confirmed" }).send(),
    );
    const message = pipe(
      createTransactionMessage({ version: 0 }),
      (m) => setTransactionMessageFeePayerSigner(signer, m),
      (m) => setTransactionMessageLifetimeUsingBlockhash(latestBlockhash, m),
      (m) => appendTransactionMessageInstructions(typedInstructions, m),
    );
    const signed = await signTransactionMessageWithSigners(message);
    const wire = getBase64EncodedWireTransaction(signed);
    const signature = await this.rpc.write((rpc) =>
      rpc
        .sendTransaction(wire, {
          encoding: "base64",
          preflightCommitment: "confirmed",
          skipPreflight: false,
        })
        .send(),
    );
    // `sendTransaction` devuelve la misma firma de la transacción; la derivada
    // local queda como defensa si un RPC devolviera una forma inesperada.
    const sig = signature || getSignatureFromTransaction(signed);
    await this.waitForConfirmation(sig);
    return sig;
  }

  /**
   * Espera a que la tx sea visible al menos como `confirmed`. `sendTransaction`
   * solo acepta la tx para propagación: si devolvemos ahí, el verifier corre
   * inmediatamente después y puede obtener 404 aunque la tx confirme unos
   * segundos más tarde (race condition vista en approve/revoke en Devnet).
   */
  private async waitForConfirmation(sig: Signature): Promise<void> {
    const timeoutMs = this.confirmation.timeoutMs ?? CONFIRMATION_TIMEOUT_MS;
    const pollIntervalMs =
      this.confirmation.pollIntervalMs ?? CONFIRMATION_POLL_INTERVAL_MS;
    const sleep =
      this.confirmation.sleep ??
      ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
    const now = this.confirmation.now ?? (() => Date.now());
    const started = now();

    for (;;) {
      const res = await this.rpc.read((rpc) =>
        rpc.getSignatureStatuses([sig], { searchTransactionHistory: true }).send(),
      );
      const status = res.value[0];
      if (status?.err) {
        throw new AppError("CHAIN_MISMATCH", "La transacción falló on-chain", 422, {
          err: String(status.err),
        });
      }
      if (
        status?.confirmationStatus === "confirmed" ||
        status?.confirmationStatus === "finalized"
      ) {
        return;
      }
      if (now() - started > timeoutMs) {
        throw new AppError("INTERNAL", "La transacción no confirmó a tiempo", 500, {
          signature: sig,
          timeoutMs,
        });
      }
      await sleep(pollIntervalMs);
    }
  }

  private signer(): Promise<KeyPairSigner> {
    if (!this.signerPromise) {
      const secret = this.secretKey();
      if (!secret) {
        throw new AppError(
          "INTERNAL",
          "ATTESTER_SECRET_KEY es requerida cuando CHAIN_ADAPTER=solana",
        );
      }
      this.signerPromise = createKeyPairSignerFromBytes(parseAttesterSecretKey(secret));
    }
    return this.signerPromise;
  }
}
