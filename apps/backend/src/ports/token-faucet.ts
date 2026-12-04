// Puerto del faucet Devnet (clases.md §2 FaucetService). Nunca loguear claves.

export type UsdcMintResult =
  | { status: "ok"; signature: string }
  | { status: "not_configured" };

export interface TokenFaucet {
  /** Devuelve la firma de la tx de airdrop. */
  airdropSol(wallet: string, lamports: bigint): Promise<string>;
  /** Mintea USDC de prueba a la ATA de `wallet` (la crea si no existe). */
  mintUsdc(wallet: string, amount: bigint): Promise<UsdcMintResult>;
}
