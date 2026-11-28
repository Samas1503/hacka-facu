import {
  AccountRole,
  getAddressEncoder,
  getBytesEncoder,
  getProgramDerivedAddress,
  type AccountMeta,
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
import * as consortiumErrors from "./generated/errors";
import type { ConsortiumBuilderError } from "./generated/errors";
import { ConsortiumStatus } from "./generated/types";

export * from "./generated/accounts";
export * from "./generated/errors";
export * from "./generated/events";
export * from "./generated/instructions";
export * from "./generated/programs";
export * from "./generated/types";

export const PROGRAM_ID =
  "E3eDnAHVa67Wr3YKR5tz875VGrt1ZdHmnrr1pEXjfFwj" as Address;
export const USDC_DECIMALS = 6;
export const EVENT_IX_TAG_LE = new Uint8Array([228, 69, 165, 46, 81, 203, 154, 29]);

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

export function withOrderedRemainingAccounts<
  TInstruction extends { accounts: readonly AccountMeta[] },
>(
  instruction: TInstruction,
  accounts: readonly (Address | HasAddress)[],
  options: { writable?: boolean } = {},
): Omit<TInstruction, "accounts"> & { accounts: AccountMeta[] } {
  const role = options.writable === false ? AccountRole.READONLY : AccountRole.WRITABLE;
  const metas = accounts.map((account) => ({
    address: typeof account === "string" ? account : account.address,
    role,
  }));
  return {
    ...instruction,
    accounts: [...instruction.accounts, ...metas],
  };
}

export function stripEventCpiTag(data: ReadonlyUint8Array): ReadonlyUint8Array {
  if (
    data.length < 8 ||
    !EVENT_IX_TAG_LE.every((byte, index) => data[index] === byte)
  ) {
    throw new Error("No es una inner instruction de evento Anchor emit_cpi");
  }
  return data.slice(8);
}

export function consortiumStatusLabel(status: ConsortiumStatus): string {
  switch (status) {
    case ConsortiumStatus.Open:
      return "Abierto";
    case ConsortiumStatus.Sealed:
      return "Sellado";
    case ConsortiumStatus.Awarded:
      return "Adjudicado";
    case ConsortiumStatus.Lost:
      return "No adjudicado";
    case ConsortiumStatus.Refunded:
      return "Reembolsado";
    case ConsortiumStatus.Closed:
      return "Cerrado";
  }
}

export function consortiumErrorLabel(code: ConsortiumBuilderError): string {
  switch (code) {
    case consortiumErrors.CONSORTIUM_BUILDER_ERROR__UNAUTHORIZED: return "No autorizado";
    case consortiumErrors.CONSORTIUM_BUILDER_ERROR__INVALID_ATTESTER: return "Attester inválido";
    case consortiumErrors.CONSORTIUM_BUILDER_ERROR__ATTESTATION_REVOKED: return "La attestation está revocada";
    case consortiumErrors.CONSORTIUM_BUILDER_ERROR__ATTESTATION_EXPIRED: return "La attestation está vencida";
    case consortiumErrors.CONSORTIUM_BUILDER_ERROR__ATTESTATION_MISMATCH: return "La attestation no corresponde al miembro";
    case consortiumErrors.CONSORTIUM_BUILDER_ERROR__TOO_MANY_MEMBERS: return "Demasiados miembros";
    case consortiumErrors.CONSORTIUM_BUILDER_ERROR__TOO_FEW_MEMBERS: return "Se requieren al menos dos miembros";
    case consortiumErrors.CONSORTIUM_BUILDER_ERROR__DUPLICATE_MEMBER: return "Miembro duplicado";
    case consortiumErrors.CONSORTIUM_BUILDER_ERROR__INVALID_SHARES: return "Shares inválidos";
    case consortiumErrors.CONSORTIUM_BUILDER_ERROR__INSUFFICIENT_LOCAL_SHARE: return "El cupo local debe ser al menos 30%";
    case consortiumErrors.CONSORTIUM_BUILDER_ERROR__CREATOR_NOT_MEMBER: return "El creador debe ser miembro";
    case consortiumErrors.CONSORTIUM_BUILDER_ERROR__INVALID_DEADLINE: return "Deadline inválido";
    case consortiumErrors.CONSORTIUM_BUILDER_ERROR__INVALID_STATUS: return "Estado inválido";
    case consortiumErrors.CONSORTIUM_BUILDER_ERROR__DEADLINE_PASSED: return "Deadline vencido";
    case consortiumErrors.CONSORTIUM_BUILDER_ERROR__DEADLINE_NOT_REACHED: return "Deadline aún no alcanzado";
    case consortiumErrors.CONSORTIUM_BUILDER_ERROR__ALREADY_SIGNED: return "El miembro ya firmó";
    case consortiumErrors.CONSORTIUM_BUILDER_ERROR__NOT_SIGNED: return "El miembro no firmó";
    case consortiumErrors.CONSORTIUM_BUILDER_ERROR__NOT_MEMBER: return "No es miembro";
    case consortiumErrors.CONSORTIUM_BUILDER_ERROR__INVALID_TOKEN_ACCOUNT: return "Token account inválida";
    case consortiumErrors.CONSORTIUM_BUILDER_ERROR__INVALID_AMOUNT: return "Monto inválido";
    case consortiumErrors.CONSORTIUM_BUILDER_ERROR__INVALID_HASH: return "Hash inválido";
    case consortiumErrors.CONSORTIUM_BUILDER_ERROR__FEE_TOO_HIGH: return "El fee máximo es 100 bps (1%)";
    case consortiumErrors.CONSORTIUM_BUILDER_ERROR__MATH_OVERFLOW: return "Overflow aritmético";
    case consortiumErrors.CONSORTIUM_BUILDER_ERROR__RESERVE_TOO_HIGH: return "La reserva máxima es 3000 bps (30%)";
    case consortiumErrors.CONSORTIUM_BUILDER_ERROR__INSUFFICIENT_RESERVE: return "Reserva insuficiente";
    case consortiumErrors.CONSORTIUM_BUILDER_ERROR__TOO_MANY_PAYEES: return "Demasiados destinatarios de gastos";
    case consortiumErrors.CONSORTIUM_BUILDER_ERROR__DUPLICATE_PAYEE: return "Destinatario de gastos duplicado";
    case consortiumErrors.CONSORTIUM_BUILDER_ERROR__MISSING_PAYEES: return "Faltan destinatarios para la reserva";
    case consortiumErrors.CONSORTIUM_BUILDER_ERROR__PAYEE_NOT_ALLOWED: return "Destinatario no permitido";
  }
}
