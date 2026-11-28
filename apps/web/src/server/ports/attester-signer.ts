// Puerto del firmante del attester (clases.md §2 AttesterSigner · seguridad.md §1).
// Es el ÚNICO consumidor de ATTESTER_SECRET_KEY; ninguna otra clase toca la clave.

export interface AttesterSigner {
  /** Pubkey del attester (base58) == `config.attester` on-chain. */
  publicKey(): string;
  /** Firma con la keypair del attester, envía y devuelve la signature. */
  signAndSend(instructions: unknown[]): Promise<string>;
}
