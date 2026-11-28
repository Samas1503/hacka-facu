import type { Address, KeyPairSigner } from "@solana/kit";
import {
  fetchMaybeToken,
  findAssociatedTokenPda,
  getCreateAssociatedTokenIdempotentInstructionAsync,
  getMintToCheckedInstruction,
  TOKEN_PROGRAM_ADDRESS,
} from "@solana-program/token";

import type { SolanaRpc } from "./rpc";
import { USDC_DECIMALS } from "./utils";

export async function findUsdcAta(owner: Address, mint: Address): Promise<Address> {
  const [ata] = await findAssociatedTokenPda({
    owner,
    mint,
    tokenProgram: TOKEN_PROGRAM_ADDRESS,
  });
  return ata;
}

export async function getCreateUsdcAtaIdempotentInstruction(
  payer: KeyPairSigner,
  owner: Address,
  mint: Address,
) {
  const ata = await findUsdcAta(owner, mint);
  const instruction = await getCreateAssociatedTokenIdempotentInstructionAsync({
    payer,
    ata,
    owner,
    mint,
    tokenProgram: TOKEN_PROGRAM_ADDRESS,
  });
  return { ata, instruction };
}

export function getMintUsdcInstruction(
  mint: Address,
  ata: Address,
  mintAuthority: KeyPairSigner,
  amount: bigint,
) {
  return getMintToCheckedInstruction({
    mint,
    token: ata,
    mintAuthority,
    amount,
    decimals: USDC_DECIMALS,
  });
}

export async function fetchUsdcBalance(rpc: SolanaRpc, ata: Address): Promise<bigint | null> {
  const account = await fetchMaybeToken(rpc, ata, { commitment: "confirmed" });
  return account.exists ? account.data.amount : null;
}
