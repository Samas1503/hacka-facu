import { PROGRAM_ID } from "@hacka/solana-client";
import { address, getBase58Decoder } from "@solana/kit";
import { describe, expect, it } from "vitest";

import { SolanaChainVerifier } from "./chain-verifier";
import type { SolanaRpcClient } from "./rpc";

function rpcWithTransaction(response: unknown): SolanaRpcClient {
  return {
    read: async <T>(operation: (rpc: unknown) => Promise<T>): Promise<T> =>
      operation({
        getTransaction: () => ({ send: async () => response }),
      }),
  } as unknown as SolanaRpcClient;
}

const VALID_SIGNATURE = getBase58Decoder().decode(new Uint8Array(64).fill(1));

describe("SolanaChainVerifier con RPC mockeado", () => {
  const verifierFor = (response: unknown) =>
    new SolanaChainVerifier(rpcWithTransaction(response), address(PROGRAM_ID));
  const expected = {
    kind: "CREATE_CONSORTIUM" as const,
    entity: {},
  };

  it("mapea transacción inexistente/no confirmada a NOT_FOUND", async () => {
    await expect(verifierFor(null).verify(VALID_SIGNATURE, expected)).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
  });

  it("rechaza una transacción confirmada pero fallida como CHAIN_MISMATCH", async () => {
    const response = {
      slot: BigInt(1),
      blockTime: BigInt(1),
      transaction: ["AA==", "base64"],
      meta: { err: { InstructionError: [0, "Custom"] } },
      version: 0,
    };
    await expect(verifierFor(response).verify(VALID_SIGNATURE, expected)).rejects.toMatchObject({
      code: "CHAIN_MISMATCH",
    });
  });
});
