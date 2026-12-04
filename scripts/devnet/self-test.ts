import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { generateKeyPairSigner } from "@solana/kit";
import {
  findAttestationPda,
  findConfigPda,
  findConsortiumPda,
  findEventAuthorityPda,
  findFundVaultPda,
  findPaymentReceiptPda,
  findReserveVaultPda,
  getAttestCompanyInstructionAsync,
  getCreateConsortiumInstructionAsync,
  getDistributePaymentInstructionAsync,
  getReleaseFundInstructionAsync,
  getSetOutcomeInstruction,
  getSignAndFundInstructionAsync,
  PROGRAM_ID,
  withOrderedRemainingAccounts,
} from "@consorcios/solana-client";

import { createSignerFromSecret, exportKeypairBytes } from "./lib/keypairs";
import { sha256Bytes, writeJsonAtomic } from "./lib/utils";

async function testPdaVectors(): Promise<void> {
    assert.equal((await findConfigPda())[0], "FWgqZWtXg8hJEBP59r4q1Zz7oiEThUSF3PDETsoZ3W1C");
    assert.equal((await findAttestationPda(PROGRAM_ID))[0], "6GHqSAyD6nbfN69nAdG3i6BGWYUs3rjuUuosKfU1nEMV");
    const [consortium] = await findConsortiumPda(PROGRAM_ID, 42n);
    assert.equal(consortium, "E4U4mgayE28V4LKcSaLwnLsXX4RCF5rrEhwVWcvoVjvb");
    assert.equal((await findFundVaultPda(consortium))[0], "5t4zrSp1hSRwbSj6xad3gqJjpbkpbzf55ZtoMYqzTBRk");
    assert.equal((await findReserveVaultPda(consortium))[0], "DE67v16BxuuGQD3jsGfsmWnkfRr9Xc97thspx2QTa7K5");
    assert.equal(
      (await findPaymentReceiptPda(consortium, new Uint8Array(32).fill(9)))[0],
      "Gd5syCm6iJ5mWAnkJnPpFZef7i2J2WexJkKrbwcDjmB3",
    );
    assert.equal((await findEventAuthorityPda())[0], "8PVHq34dRYvbDBDyf7tRcWBPy6RwgBJDPRaAm3qcRsJw");
}

async function testKeypairParsing(): Promise<void> {
  const signer = await generateKeyPairSigner(true);
  const secret = Array.from(await exportKeypairBytes(signer));
  const reparsed = await createSignerFromSecret(JSON.stringify(secret), "test secret");
  assert.equal(reparsed.address, signer.address);
}

async function testAtomicJson(): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), "hacka-devnet-selftest-"));
  try {
    const path = join(dir, "test.json");
    writeJsonAtomic(path, { bigint: 123n, bytes: new Uint8Array([1, 2, 255]) }, 0o600);
    const parsed = JSON.parse(readFileSync(path, "utf8")) as { bigint: string; bytes: string };
    assert.equal(parsed.bigint, "123");
    assert.equal(parsed.bytes, "0x0102ff");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

async function testInstructionSerialization(): Promise<void> {
  const attester = await generateKeyPairSigner();
  const member1 = await generateKeyPairSigner();
  const member2 = await generateKeyPairSigner();
  const member3 = await generateKeyPairSigner();
  const payer = await generateKeyPairSigner();
  const eventAuthority = await findEventAuthorityPda();
  const referenceHash = sha256Bytes("self-test-payment");
  const mint = PROGRAM_ID; // address válida cualquiera; este test nunca envía la instrucción.
  const ata1 = member2.address;
  const ata2 = member3.address;
  const ata3 = payer.address;

  const attest = await getAttestCompanyInstructionAsync({
    attester,
    authority: member1.address,
    eventAuthority,
    program: PROGRAM_ID,
    rootHash: sha256Bytes("root"),
    cuitCommitment: sha256Bytes("cuit"),
    isLocal: true,
    expiresAt: Math.floor(Date.now() / 1000) + 86_400,
  });
  assert.ok(attest.data && attest.data.length > 8, "attest_company serializado");

  const [consortium] = await findConsortiumPda(member1.address, 42n);
  const create = await getCreateConsortiumInstructionAsync({
    creator: member1,
    consortium,
    usdcMint: mint,
    eventAuthority,
    program: PROGRAM_ID,
    id: 42n,
    members: [
      { authority: member1.address, shareBps: 4_500, fundAmount: 45_000_000n },
      { authority: member2.address, shareBps: 3_500, fundAmount: 35_000_000n },
      { authority: member3.address, shareBps: 2_000, fundAmount: 20_000_000n },
    ],
    representativeIndex: 0,
    contractHash: sha256Bytes("contract"),
    tenderRefHash: sha256Bytes("tender"),
    deadlineTs: Math.floor(Date.now() / 1000) + 3_600,
    reserveBps: 0,
    expensePayees: [],
  });
  const createWithRemaining = withOrderedRemainingAccounts(create, [member1.address, member2.address, member3.address], {
    writable: false,
  });
  assert.equal(createWithRemaining.accounts?.at(-1)?.address, member3.address);

  const sign = await getSignAndFundInstructionAsync({
    member: member1,
    consortium,
    usdcMint: mint,
    memberAta: ata1,
    eventAuthority,
    program: PROGRAM_ID,
  });
  assert.ok(sign.data && sign.data.length >= 8, "sign_and_fund serializado");

  const outcome = getSetOutcomeInstruction({
    representative: member1,
    consortium,
    eventAuthority,
    program: PROGRAM_ID,
    awarded: true,
  });
  assert.equal(outcome.data?.[8], 1, "set_outcome(true) mantiene el vector del cliente");

  const distribute = await getDistributePaymentInstructionAsync({
    payer,
    consortium,
    usdcMint: mint,
    payerAta: ata1,
    treasury: ata2,
    eventAuthority,
    program: PROGRAM_ID,
    amount: 50_000_000n,
    referenceHash,
  });
  const distributeWithMembers = withOrderedRemainingAccounts(distribute, [ata1, ata2, ata3], { writable: true });
  assert.deepEqual(
    distributeWithMembers.accounts?.slice(-3).map((account) => account.address),
    [ata1, ata2, ata3],
    "remaining accounts de distribute_payment en orden exacto de miembros",
  );

  const release = await getReleaseFundInstructionAsync({
    executor: member1,
    consortium,
    usdcMint: mint,
    eventAuthority,
    program: PROGRAM_ID,
  });
  assert.ok(release.data && release.data.length >= 8, "release_fund serializado");
}

function testPaymentSplitInvariants(): void {
  const amount = 50_000_000n;
  const fee = (amount * 50n) / 10_000n;
  const reserve = 0n;
  const net = amount - fee - reserve;
  const shares = [4_500n, 3_500n, 2_000n];
  const parts = shares.map((share) => (net * share) / 10_000n);
  parts[parts.length - 1] += net - parts.reduce((acc, part) => acc + part, 0n);
  assert.equal(parts.reduce((acc, part) => acc + part, 0n), net);
  assert.equal(fee + net, amount);
  assert.deepEqual(parts.map(String), ["22387500", "17412500", "9950000"]);
}

async function main(): Promise<void> {
  await testPdaVectors();
  console.log("ok · vectores PDA Codama");
  await testKeypairParsing();
  console.log("ok · parseo seguro de keypairs");
  await testAtomicJson();
  console.log("ok · escritura atómica/JSON safe");
  await testInstructionSerialization();
  console.log("ok · serialización de instrucciones y remaining accounts");
  testPaymentSplitInvariants();
  console.log("ok · invariantes de split 45/35/20");
  console.log("\nSELF-TEST OFFLINE OK: no se hicieron llamadas RPC ni transacciones.");
}

main().catch((error) => {
  console.error(error instanceof Error ? error.stack ?? error.message : String(error));
  process.exit(1);
});
