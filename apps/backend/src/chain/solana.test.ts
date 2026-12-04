import {
  EVENT_IX_TAG_LE,
  findAttestationPda,
  findConfigPda,
  findConsortiumPda,
  findEventAuthorityPda,
  findFundVaultPda,
  findPaymentReceiptPda,
  findReserveVaultPda,
  getPaymentDistributedEventEncoder,
  PROGRAM_ID,
  decodeConsortiumBuilderEventCpi,
} from "@consorcios/solana-client";
import {
  address,
  getBase58Decoder,
  getCompiledTransactionMessageDecoder,
  getTransactionDecoder,
  type Address,
} from "@solana/kit";
import { describe, expect, it } from "vitest";

import type { SolanaChainReader } from "./chain-reader";
import type { SolanaRpcClient } from "./rpc";
import { SolanaTxBuilder } from "./tx-builder";

function testAddress(seed: number): Address {
  return getBase58Decoder().decode(new Uint8Array(32).fill(seed)) as Address;
}

const AUTHORITY = address("11111111111111111111111111111111");

describe("PDAs del cliente Codama", () => {
  it("deriva seeds canónicas con snapshots estables", async () => {
    const [config] = await findConfigPda();
    const [attestation] = await findAttestationPda(AUTHORITY);
    const [consortium] = await findConsortiumPda(AUTHORITY, BigInt(1));
    const [fundVault] = await findFundVaultPda(consortium);
    const [reserveVault] = await findReserveVaultPda(consortium);
    const [receipt] = await findPaymentReceiptPda(consortium, new Uint8Array(32).fill(2));
    const [eventAuthority] = await findEventAuthorityPda();

    expect(PROGRAM_ID).toBe("4sVjyH5prxD77mueyixQ2kq2puHZ5MW7edBR4n19E4dZ");
    expect(config).toBe("8Eyhm9pL2RCthUVFuPS3TRgFZSwofN8LwCR1JSyzLWtj");
    expect(attestation).toBe("83ywTjSsJudcA5HT4WSjTdEEuks4qJawawvvf2Bcobp4");
    expect(consortium).toBe("8NdKU5DT1vdb32R6Tcg8DXGasF5cey2pu8fsxsuQC7hW");
    expect(fundVault).toBe("HnutZLTe9KKGFjJtSqaFKjoQVXupKHcH3dyB7HxmnENC");
    expect(reserveVault).toBe("GheFnTzSL6VE4dhRUasQmYTabwrEPFZQ58r94P1yYg4F");
    expect(receipt).toBe("865xjsxQYjYrDf8yTe8pbgQahxSRgChTkxvvonjue9bt");
    expect(eventAuthority).toBe("FUsoSakHabBZnZoZpmc5GrvbvvzTkCfoNFcp3qBjcwtF");
  });
});

describe("decoder de eventos emit_cpi", () => {
  it("stripea el tag Anchor y decodifica PaymentDistributed con reserve", () => {
    const consortium = testAddress(9);
    const payload = getPaymentDistributedEventEncoder().encode({
      consortium,
      referenceHash: new Uint8Array(32).fill(3),
      amount: BigInt(1_000),
      fee: BigInt(25),
      reserve: BigInt(75),
      shares: [BigInt(600), BigInt(300)],
      timestamp: BigInt(1_700_000_000),
    });
    const wire = new Uint8Array(EVENT_IX_TAG_LE.length + payload.length);
    wire.set(EVENT_IX_TAG_LE, 0);
    wire.set(payload, EVENT_IX_TAG_LE.length);

    const decoded = decodeConsortiumBuilderEventCpi(wire);
    expect(decoded.data).toMatchObject({
      consortium,
      amount: BigInt(1_000),
      fee: BigInt(25),
      reserve: BigInt(75),
      shares: [BigInt(600), BigInt(300)],
    });
    expect(() => decodeConsortiumBuilderEventCpi(payload)).toThrow(/evento Anchor/);
  });
});

describe("SolanaTxBuilder", () => {
  it("serializa una unsigned tx parseable con blockhash y fee payer correctos", async () => {
    const member = testAddress(4);
    const mint = testAddress(5);
    const attester = testAddress(6);
    const consortium = testAddress(7);
    const blockhash = getBase58Decoder().decode(new Uint8Array(32).fill(8));

    const rpc = {
      read: async <T>(operation: (rpc: unknown) => Promise<T>): Promise<T> =>
        operation({
          getLatestBlockhash: () => ({
            send: async () => ({
              value: { blockhash, lastValidBlockHeight: BigInt(1234) },
            }),
          }),
        }),
    } as unknown as SolanaRpcClient;
    const reader = {
      getConfig: async () => ({ attester, usdcMint: mint, treasury: testAddress(10) }),
      getConsortium: async () => ({
        mint,
        members: [{ authority: member, shareBps: 10_000, fundAmount: BigInt(1) }],
      }),
    } as unknown as SolanaChainReader;

    const builder = new SolanaTxBuilder(rpc, reader, address(PROGRAM_ID));
    const unsigned = await builder.signAndFund({ consortium, member });
    expect(unsigned.version).toBe(0);
    expect(unsigned.blockhash).toBe(blockhash);
    expect(unsigned.lastValidBlockHeight).toBe(1234);

    const wire = Uint8Array.from(Buffer.from(unsigned.base64, "base64"));
    const transaction = getTransactionDecoder().decode(wire);
    const message = getCompiledTransactionMessageDecoder().decode(transaction.messageBytes);
    const instructions = "instructions" in message ? message.instructions : [];
    expect(instructions).toHaveLength(1);
    expect(transaction.signatures[member]).toBeNull();
    expect(Object.values(transaction.signatures).every((sig) => sig === null)).toBe(true);
  });
});
