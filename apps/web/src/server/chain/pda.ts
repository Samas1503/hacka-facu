import {
  address,
  getAddressEncoder,
  getProgramDerivedAddress,
  getU64Encoder,
  type Address,
} from "@solana/kit";

/**
 * Placeholder válido (base58, 32 bytes) cuando falta NEXT_PUBLIC_PROGRAM_ID.
 * Solo para derivar PDAs en tests/dev hasta que exista el programa real.
 * Generado de forma determinista (bytes 0xC0..); no es un programa desplegado.
 */
export const PLACEHOLDER_PROGRAM_ID =
  "DySeBLWJ6vJiLwLvcVf5Wfj2a2pFqqTDH1xEDMXVCMHx";

export function resolveProgramId(envProgramId?: string | null): Address {
  const raw = envProgramId?.trim() || PLACEHOLDER_PROGRAM_ID;
  return address(raw);
}

/**
 * PDA `["consortium", creator, id_le_u64]` — contratos.md §2.
 */
export async function deriveConsortiumPda(
  creator: string,
  onchainId: bigint,
  programId?: string | null,
): Promise<Address> {
  const programAddress = resolveProgramId(programId);
  const addressEncoder = getAddressEncoder();
  const u64Encoder = getU64Encoder();
  const [pda] = await getProgramDerivedAddress({
    programAddress,
    seeds: [
      "consortium",
      addressEncoder.encode(address(creator)),
      u64Encoder.encode(onchainId),
    ],
  });
  return pda;
}

/**
 * PDA `["fund_vault", consortium]` — contratos.md §2.
 */
export async function deriveFundVaultPda(
  consortiumPda: string,
  programId?: string | null,
): Promise<Address> {
  const programAddress = resolveProgramId(programId);
  const addressEncoder = getAddressEncoder();
  const [pda] = await getProgramDerivedAddress({
    programAddress,
    seeds: ["fund_vault", addressEncoder.encode(address(consortiumPda))],
  });
  return pda;
}
