import {
  AccountRole,
  type AccountMeta,
  type Address,
  type HasAddress,
} from "@solana/kit";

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
