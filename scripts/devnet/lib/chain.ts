import { existsSync, readFileSync } from "node:fs";

import type { Address, KeyPairSigner, ProgramDerivedAddress } from "@solana/kit";
import {
  fetchMaybeConfig,
  findConfigPda,
  findEventAuthorityPda,
  getInitializeConfigInstructionAsync,
  PROGRAM_ID,
  type Config,
} from "@consorcios/solana-client";

import { asAddress, createSignerFromSecret, keypairPathFromEnv, loadKeypairSigner } from "./keypairs";
import { rpcCall, type RpcRuntime } from "./rpc";
import { getCreateUsdcAtaIdempotentInstruction } from "./token";
import { outFile } from "./utils";

export const DEVNET_FEE_BPS = 50;

export type UsdcMintMetadata = {
  mint?: string;
  mintAuthority?: string;
  decimals?: number;
};

export function readUsdcMintMetadata(): UsdcMintMetadata {
  const path = outFile("usdc-mint.json");
  if (!existsSync(path)) return {};
  try {
    return JSON.parse(readFileSync(path, "utf8")) as UsdcMintMetadata;
  } catch {
    return {};
  }
}

/** USDC_MINT tiene prioridad; después NEXT_PUBLIC_USDC_MINT y por último out/usdc-mint.json. */
export function resolveUsdcMint(): Address {
  const raw = process.env.USDC_MINT ?? process.env.NEXT_PUBLIC_USDC_MINT ?? readUsdcMintMetadata().mint;
  if (!raw) {
    throw new Error("Falta el mint USDC-test. Corré create-usdc-mint.ts o configurá USDC_MINT.");
  }
  return asAddress(raw, "USDC_MINT");
}

export async function loadMintAuthority(): Promise<KeyPairSigner> {
  if (process.env.USDC_MINT_AUTHORITY_SECRET) {
    return createSignerFromSecret(process.env.USDC_MINT_AUTHORITY_SECRET, "USDC_MINT_AUTHORITY_SECRET");
  }
  const path = keypairPathFromEnv("USDC_MINT_AUTHORITY_KEYPAIR", "hacka-usdc-mint-authority.json");
  return loadKeypairSigner(path, "mint authority USDC-test");
}

export async function configPda(): Promise<Address> {
  return (await findConfigPda())[0];
}

export async function eventAuthorityPda(): Promise<ProgramDerivedAddress> {
  return findEventAuthorityPda();
}

export async function fetchConfig(runtime: RpcRuntime) {
  const pda = await configPda();
  const account = await rpcCall(runtime, "leer Config", (rpc) =>
    fetchMaybeConfig(rpc, pda, { commitment: "confirmed" }),
  );
  return { pda, account };
}

export function configMatches(
  config: Config,
  expected: { attester: Address; usdcMint: Address; treasury: Address; feeBps: number },
): boolean {
  return (
    config.attester === expected.attester &&
    config.usdcMint === expected.usdcMint &&
    config.treasury === expected.treasury &&
    config.feeBps === expected.feeBps
  );
}

/** Instrucciones para crear la ATA treasury (idempotente) e inicializar Config en la misma tx. */
export async function getInitializeConfigInstructions(input: {
  admin: KeyPairSigner;
  attester: Address;
  usdcMint: Address;
  treasuryOwner: Address;
  feeBps?: number;
}) {
  const feeBps = input.feeBps ?? DEVNET_FEE_BPS;
  const { ata: treasury, instruction: createTreasuryAta } = await getCreateUsdcAtaIdempotentInstruction(
    input.admin,
    input.treasuryOwner,
    input.usdcMint,
  );
  const initialize = await getInitializeConfigInstructionAsync({
    admin: input.admin,
    usdcMint: input.usdcMint,
    treasury,
    attester: input.attester,
    usdcMintArg: input.usdcMint,
    treasuryArg: treasury,
    feeBps,
  });
  return {
    treasury,
    feeBps,
    instructions: [createTreasuryAta, initialize],
  };
}

export function programId(): Address {
  return PROGRAM_ID;
}
