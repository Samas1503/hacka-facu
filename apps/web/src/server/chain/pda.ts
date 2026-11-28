import {
  address,
  getAddressEncoder,
  getProgramDerivedAddress,
  getU64Encoder,
  type Address,
} from "@solana/kit";

/** Programa Anchor real de consortium_builder (contratos.md). Se usa como
 * fallback si la pública no está configurada para no derivar PDAs de un programa inexistente.
 */
export const PLACEHOLDER_PROGRAM_ID =
  "E3eDnAHVa67Wr3YKR5tz875VGrt1ZdHmnrr1pEXjfFwj";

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
