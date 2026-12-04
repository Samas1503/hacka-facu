import { PROGRAM_ID } from "@consorcios/solana-client";
import {
  address,
  createKeyPairSignerFromPrivateKeyBytes,
  getAddressEncoder,
  getBase58Decoder,
  type Blockhash,
} from "@solana/kit";
import { describe, expect, it, vi } from "vitest";

import { SolanaAttesterSigner } from "./solana-attester-signer";
import { SolanaTxBuilder } from "./tx-builder";
import type { SolanaChainReader } from "./chain-reader";
import type { SolanaRpcClient } from "./rpc";

async function deterministicKeypairSecret(fill: number): Promise<{
  secretBase58: string;
  publicKey: string;
}> {
  const privateKeyBytes = new Uint8Array(32).fill(fill);
  const signer = await createKeyPairSignerFromPrivateKeyBytes(privateKeyBytes);
  const publicKeyBytes = getAddressEncoder().encode(signer.address);
  const keypairBytes = new Uint8Array([...privateKeyBytes, ...publicKeyBytes]);
  return {
    secretBase58: getBase58Decoder().decode(keypairBytes),
    publicKey: signer.address,
  };
}

type SignatureStatusMock = {
  confirmationStatus?: "processed" | "confirmed" | "finalized";
  err?: unknown;
} | null;

function rpcMock(
  signature: string,
  sentWireTransactions: string[],
  statuses: SignatureStatusMock[] = [{ confirmationStatus: "confirmed" }],
): { rpc: SolanaRpcClient; signatureStatusCalls: () => number } {
  const blockhash = getBase58Decoder().decode(new Uint8Array(32).fill(4)) as Blockhash;
  let statusCalls = 0;
  const rpc = {
    read: async <T>(operation: (rpc: unknown) => Promise<T>): Promise<T> =>
      operation({
        getLatestBlockhash: () => ({
          send: async () => ({
            value: { blockhash, lastValidBlockHeight: BigInt(1000) },
          }),
        }),
        getSignatureStatuses: () => ({
          send: async () => {
            statusCalls += 1;
            const index = Math.min(statusCalls - 1, statuses.length - 1);
            return { value: [statuses[index] ?? null] };
          },
        }),
      }),
    write: async <T>(operation: (rpc: unknown) => Promise<T>): Promise<T> =>
      operation({
        sendTransaction: (wire: string) => ({
          send: async () => {
            sentWireTransactions.push(wire);
            return signature;
          },
        }),
      }),
  } as unknown as SolanaRpcClient;
  return { rpc, signatureStatusCalls: () => statusCalls };
}

async function attestInstructions(
  rpc: SolanaRpcClient,
  attesterPublicKey: string,
  authorityPublicKey: string,
): Promise<unknown[]> {
  // Pasamos por el builder real: attester queda como noop signer allí y el
  // signer real se agrega después como fee payer. Antes del fix, Kit rechazaba
  // la tx por dos signer objects distintos para la misma address.
  const txBuilder = new SolanaTxBuilder(
    rpc,
    {
      getConfig: async () => ({
        attester: attesterPublicKey,
        usdcMint: authorityPublicKey,
        treasury: authorityPublicKey,
      }),
    } as unknown as SolanaChainReader,
    address(PROGRAM_ID),
  );
  return txBuilder.attest({
    authority: authorityPublicKey,
    rootHash: new Uint8Array(32).fill(1),
    cuitCommitment: new Uint8Array(32).fill(2),
    isLocal: true,
    expiresAt: BigInt(1800000000),
  });
}

describe("SolanaAttesterSigner", () => {
  it("firma attest usando el mismo signer real como cuenta de la instrucción y fee payer", async () => {
    const keypair = await deterministicKeypairSecret(21);
    // Autoridad arbitrary pero válida; las PDAs de attestation/eventAuthority las
    // deriva el builder real con el mismo PROGRAM_ID de producción.
    const authority = await deterministicKeypairSecret(22);
    const signature = getBase58Decoder().decode(new Uint8Array(64).fill(9));
    const sentWireTransactions: string[] = [];
    const { rpc, signatureStatusCalls } = rpcMock(signature, sentWireTransactions);
    const signer = new SolanaAttesterSigner(rpc, () => keypair.secretBase58);
    const instructions = await attestInstructions(rpc, keypair.publicKey, authority.publicKey);

    await expect(signer.signAndSend(instructions)).resolves.toBe(signature);
    expect(sentWireTransactions).toHaveLength(1);
    expect(signatureStatusCalls()).toBe(1);
  });

  it("no devuelve la firma hasta que la transacción esté confirmed", async () => {
    const keypair = await deterministicKeypairSecret(23);
    const authority = await deterministicKeypairSecret(24);
    const signature = getBase58Decoder().decode(new Uint8Array(64).fill(8));
    const sentWireTransactions: string[] = [];
    const { rpc, signatureStatusCalls } = rpcMock(signature, sentWireTransactions, [
      null,
      { confirmationStatus: "processed" },
      { confirmationStatus: "confirmed" },
    ]);
    const sleepResolvers: Array<() => void> = [];
    const sleep = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          sleepResolvers.push(resolve);
        }),
    );
    const signer = new SolanaAttesterSigner(rpc, () => keypair.secretBase58, {
      pollIntervalMs: 1,
      sleep,
    });
    const instructions = await attestInstructions(rpc, keypair.publicKey, authority.publicKey);

    let settled = false;
    const pending = signer.signAndSend(instructions).then((sig) => {
      settled = true;
      return sig;
    });

    await vi.waitFor(() => {
      expect(sleepResolvers).toHaveLength(1);
    });
    expect(signatureStatusCalls()).toBe(1);
    expect(settled).toBe(false);

    sleepResolvers[0]!();
    await vi.waitFor(() => {
      expect(sleepResolvers).toHaveLength(2);
    });
    expect(signatureStatusCalls()).toBe(2);
    expect(settled).toBe(false);

    sleepResolvers[1]!();
    await expect(pending).resolves.toBe(signature);
    expect(settled).toBe(true);
    expect(signatureStatusCalls()).toBe(3);
    expect(sleep).toHaveBeenCalledTimes(2);
  });

  it("falla con CHAIN_MISMATCH si la transacción quedó con error on-chain", async () => {
    const keypair = await deterministicKeypairSecret(25);
    const authority = await deterministicKeypairSecret(26);
    const signature = getBase58Decoder().decode(new Uint8Array(64).fill(7));
    const sentWireTransactions: string[] = [];
    const { rpc } = rpcMock(signature, sentWireTransactions, [
      { confirmationStatus: "processed", err: { InstructionError: [0, { Custom: 1 }] } },
    ]);
    const signer = new SolanaAttesterSigner(rpc, () => keypair.secretBase58);
    const instructions = await attestInstructions(rpc, keypair.publicKey, authority.publicKey);

    await expect(signer.signAndSend(instructions)).rejects.toMatchObject({
      code: "CHAIN_MISMATCH",
      message: "La transacción falló on-chain",
    });
    expect(sentWireTransactions).toHaveLength(1);
  });

  it("corta el polling si la transacción no confirma dentro del timeout", async () => {
    const keypair = await deterministicKeypairSecret(27);
    const authority = await deterministicKeypairSecret(28);
    const signature = getBase58Decoder().decode(new Uint8Array(64).fill(6));
    const sentWireTransactions: string[] = [];
    const { rpc, signatureStatusCalls } = rpcMock(signature, sentWireTransactions, [null]);
    let nowMs = 0;
    const signer = new SolanaAttesterSigner(rpc, () => keypair.secretBase58, {
      timeoutMs: 1,
      pollIntervalMs: 1,
      now: () => nowMs,
      sleep: async () => {
        nowMs += 2;
      },
    });
    const instructions = await attestInstructions(rpc, keypair.publicKey, authority.publicKey);

    await expect(signer.signAndSend(instructions)).rejects.toMatchObject({
      code: "INTERNAL",
      message: "La transacción no confirmó a tiempo",
    });
    expect(signatureStatusCalls()).toBe(2);
  });
});
