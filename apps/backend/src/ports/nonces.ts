// Puerto de nonces SIWS (seguridad.md §2): un solo uso, vencidos a los 5 min.
// `consume` es atómico: true solo si el nonce existe, es de esa wallet, no
// venció y no se usó; en ese caso queda marcado como usado.
export interface NonceInput {
  nonce: string;
  wallet: string;
  expiresAt: Date;
}

export interface NoncesStore {
  create(input: NonceInput): Promise<void>;
  consume(nonce: string, wallet: string, now: Date): Promise<boolean>;
}
