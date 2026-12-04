import {
  EVENT_IX_TAG_LE,
  PROGRAM_ID,
  findAttestationPda,
  findConfigPda,
  findConsortiumPda,
  findEventAuthorityPda,
  findFundVaultPda,
  findReserveVaultPda,
  getConsortiumCreatedEventEncoder,
  getCreateConsortiumInstructionAsync,
  withOrderedRemainingAccounts,
} from "@consorcios/solana-client";
import {
  address,
  appendTransactionMessageInstructions,
  compileTransactionMessage,
  createKeyPairSignerFromPrivateKeyBytes,
  createTransactionMessage,
  getBase58Decoder,
  getBase64EncodedWireTransaction,
  getSignatureFromTransaction,
  pipe,
  setTransactionMessageFeePayerSigner,
  setTransactionMessageLifetimeUsingBlockhash,
  signTransactionMessageWithSigners,
  type Blockhash,
  type Instruction,
} from "@solana/kit";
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

async function signerFromSeed(fill: number) {
  return createKeyPairSignerFromPrivateKeyBytes(new Uint8Array(32).fill(fill));
}

/**
 * Fixture sintético pero coherente con el decoder real: construye, firma y
 * serializa una tx v0 con la instrucción Codama de createConsortium, y agrega
 * en `meta.innerInstructions` el evento emit_cpi codificado con el encoder real.
 * No depende de RPC ni de valores efímeros: todas las keys derivan de seeds fijas.
 */
async function createConsortiumTxFixture() {
  const programId = address(PROGRAM_ID);
  const creator = await signerFromSeed(7);
  const mint = (await signerFromSeed(8)).address;
  const id = BigInt(1);
  const contractHash = new Uint8Array(32).fill(11);
  const tenderRefHash = new Uint8Array(32).fill(12);
  const deadlineTs = BigInt(1800000000);

  const [consortium] = await findConsortiumPda(creator.address, id, {
    programAddress: programId,
  });
  const [configPda, fundVault, reserveVault, eventAuthority, attestation] =
    await Promise.all([
      findConfigPda({ programAddress: programId }),
      findFundVaultPda(consortium, { programAddress: programId }),
      findReserveVaultPda(consortium, { programAddress: programId }),
      findEventAuthorityPda({ programAddress: programId }),
      findAttestationPda(creator.address, { programAddress: programId }),
    ]);

  const instruction = await getCreateConsortiumInstructionAsync(
    {
      creator,
      config: configPda,
      consortium,
      usdcMint: mint,
      fundVault,
      reserveVault,
      eventAuthority,
      program: programId,
      id,
      members: [
        {
          authority: creator.address,
          shareBps: 10_000,
          fundAmount: BigInt(1000),
        },
      ],
      representativeIndex: 0,
      contractHash,
      tenderRefHash,
      deadlineTs,
      reserveBps: 0,
      expensePayees: [],
    },
    { programAddress: programId },
  );
  const ordered = withOrderedRemainingAccounts(instruction, [attestation[0]], {
    writable: false,
  });

  const blockhash = getBase58Decoder().decode(new Uint8Array(32).fill(3)) as Blockhash;
  const message = pipe(
    createTransactionMessage({ version: 0 }),
    (m) => setTransactionMessageFeePayerSigner(creator, m),
    (m) =>
      setTransactionMessageLifetimeUsingBlockhash(
        { blockhash, lastValidBlockHeight: BigInt(1000) },
        m,
      ),
    (m) => appendTransactionMessageInstructions([ordered as Instruction], m),
  );
  const compiledMessage = compileTransactionMessage(message);
  const programAccountIndex = compiledMessage.staticAccounts.findIndex(
    (account) => account === programId,
  );
  if (programAccountIndex < 0) throw new Error("fixture sin program account");

  const signed = await signTransactionMessageWithSigners(message);
  const wire = getBase64EncodedWireTransaction(signed);
  const signature = getSignatureFromTransaction(signed);

  const eventPayload = getConsortiumCreatedEventEncoder().encode({
    consortium,
    creator: creator.address,
    id,
    representative: creator.address,
    contractHash,
    tenderRefHash,
    deadlineTs,
    fundTotal: BigInt(1000),
    localShareBps: 10_000,
    reserveBps: 0,
    timestamp: BigInt(456),
  });
  const innerInstructionData = new Uint8Array([
    ...EVENT_IX_TAG_LE,
    ...eventPayload,
  ]);

  const response = {
    slot: BigInt(123),
    blockTime: BigInt(456),
    transaction: [wire, "base64"],
    meta: {
      err: null,
      fee: BigInt(5000),
      preBalances: [],
      postBalances: [],
      innerInstructions: [
        {
          index: 0,
          instructions: [
            {
              programIdIndex: programAccountIndex,
              accounts: [],
              data: getBase58Decoder().decode(innerInstructionData),
              stackHeight: 2,
            },
          ],
        },
      ],
      logMessages: [],
      preTokenBalances: [],
      postTokenBalances: [],
      rewards: [],
      loadedAddresses: { readonly: [], writable: [] },
    },
    version: 0,
  };

  return {
    response,
    signature,
    consortium,
    creator: creator.address,
    fundVault,
    reserveVault,
    eventAuthority,
  };
}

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

  it("acepta una createConsortium válida cuyas vaults/eventAuthority son las PDAs canónicas", async () => {
    const fixture = await createConsortiumTxFixture();
    const verifier = verifierFor(fixture.response);

    const verified = await verifier.verify(fixture.signature, {
      kind: "CREATE_CONSORTIUM",
      entity: {
        consortiumPda: fixture.consortium,
        signer: fixture.creator,
      },
    });

    expect(verified.kind).toBe("CREATE_CONSORTIUM");
    expect(verified.slot).toBe(BigInt(123));
    expect(verified.accounts.consortium).toBe(fixture.consortium);
    expect(verified.accounts.fundVault).toBe(fixture.fundVault[0]);
    expect(verified.accounts.reserveVault).toBe(fixture.reserveVault[0]);
    expect(verified.accounts.eventAuthority).toBe(fixture.eventAuthority[0]);
  });
});
