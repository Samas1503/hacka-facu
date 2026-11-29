import { PROGRAM_ID } from "@hacka/solana-client";
import {
  address,
  createKeyPairSignerFromPrivateKeyBytes,
  getAddressEncoder,
  getBase58Decoder,
  type Blockhash,
} from "@solana/kit";
import { describe, expect, it } from "vitest";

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

function rpcMock(signature: string, sentWireTransactions: string[]): SolanaRpcClient {
  const blockhash = getBase58Decoder().decode(new Uint8Array(32).fill(4)) as Blockhash;
  return {
    read: async <T>(operation: (rpc: unknown) => Promise<T>): Promise<T> =>
      operation({
        getLatestBlockhash: () => ({
          send: async () => ({
            value: { blockhash, lastValidBlockHeight: BigInt(1000) },
          }),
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
}

describe("SolanaAttesterSigner", () => {
  it("firma attest usando el mismo signer real como cuenta de la instrucción y fee payer", async () => {
    const keypair = await deterministicKeypairSecret(21);
    // Autoridad arbitrary pero válida; las PDAs de attestation/eventAuthority las
    // deriva el builder real con el mismo PROGRAM_ID de producción.
    const authority = await deterministicKeypairSecret(22);
    const signature = getBase58Decoder().decode(new Uint8Array(64).fill(9));
    const sentWireTransactions: string[] = [];
    const rpc = rpcMock(signature, sentWireTransactions);
    const signer = new SolanaAttesterSigner(rpc, () => keypair.secretBase58);

    // Pasamos por el builder real: attester queda como noop signer allí y el
    // signer real se agrega después como fee payer. Antes del fix, Kit rechazaba
    // la tx por dos signer objects distintos para la misma address.
    const txBuilder = new SolanaTxBuilder(
      rpc,
      {
        getConfig: async () => ({
          attester: keypair.publicKey,
          usdcMint: authority.publicKey,
          treasury: authority.publicKey,
        }),
      } as unknown as SolanaChainReader,
      address(PROGRAM_ID),
    );
    const instructions = await txBuilder.attest({
      authority: authority.publicKey,
      rootHash: new Uint8Array(32).fill(1),
      cuitCommitment: new Uint8Array(32).fill(2),
      isLocal: true,
      expiresAt: BigInt(1800000000),
    });

    await expect(signer.signAndSend(instructions)).resolves.toBe(signature);
    expect(sentWireTransactions).toHaveLength(1);
  });
});
