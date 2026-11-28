import {
  getAddressEncoder,
  getBytesEncoder,
  getProgramDerivedAddress,
  type Address,
  type HasAddress,
  type ProgramDerivedAddress,
  type ReadonlyUint8Array,
} from "@solana/kit";

import {
  findAttestationPda as findAttestationPdaGenerated,
  findConfigPda as findConfigPdaGenerated,
  findFundVaultPda as findFundVaultPdaGenerated,
  findPaymentReceiptPda as findPaymentReceiptPdaGenerated,
  findReserveVaultPda as findReserveVaultPdaGenerated,
} from "./generated/pdas";
import { PROGRAM_ID } from "./constants";

export type PdaConfig = {
  programAddress?: Address | HasAddress | undefined;
};

const textEncoder = new TextEncoder();

function seed(text: string): ReadonlyUint8Array {
  return textEncoder.encode(text);
}

function programAddress(config: PdaConfig): Address | HasAddress {
  return config.programAddress ?? PROGRAM_ID;
}

export function findConfigPda(
  config: PdaConfig = {},
): Promise<ProgramDerivedAddress> {
  return findConfigPdaGenerated({ programAddress: programAddress(config) });
}

export function findAttestationPda(
  authority: Address | HasAddress,
  config: PdaConfig = {},
): Promise<ProgramDerivedAddress> {
  return findAttestationPdaGenerated(
    { authority },
    { programAddress: programAddress(config) },
  );
}

export async function findConsortiumPda(
  creator: Address | HasAddress,
  id: bigint | number,
  config: PdaConfig = {},
): Promise<ProgramDerivedAddress> {
  const idBytes = new Uint8Array(8);
  new DataView(idBytes.buffer).setBigUint64(0, BigInt(id), true);
  const configuredProgram = programAddress(config);
  const program =
    typeof configuredProgram === "string"
      ? configuredProgram
      : configuredProgram.address;
  return getProgramDerivedAddress({
    programAddress: program,
    seeds: [
      getBytesEncoder().encode(seed("consortium")),
      getAddressEncoder().encode(creator),
      idBytes,
    ],
  });
}

export function findFundVaultPda(
  consortium: Address | HasAddress,
  config: PdaConfig = {},
): Promise<ProgramDerivedAddress> {
  return findFundVaultPdaGenerated(
    { consortium },
    { programAddress: programAddress(config) },
  );
}

export function findReserveVaultPda(
  consortium: Address | HasAddress,
  config: PdaConfig = {},
): Promise<ProgramDerivedAddress> {
  return findReserveVaultPdaGenerated(
    { consortium },
    { programAddress: programAddress(config) },
  );
}

export function findPaymentReceiptPda(
  consortium: Address | HasAddress,
  referenceHash: ReadonlyUint8Array,
  config: PdaConfig = {},
): Promise<ProgramDerivedAddress> {
  return findPaymentReceiptPdaGenerated(
    { consortium, referenceHash },
    { programAddress: programAddress(config) },
  );
}

export function findEventAuthorityPda(
  config: PdaConfig = {},
): Promise<ProgramDerivedAddress> {
  const configuredProgram = programAddress(config);
  const program =
    typeof configuredProgram === "string"
      ? configuredProgram
      : configuredProgram.address;
  return getProgramDerivedAddress({
    programAddress: program,
    seeds: [getBytesEncoder().encode(seed("__event_authority"))],
  });
}
