import {
  createKeyPairSignerFromBytes,
  getBase58Encoder,
  type KeyPairSigner,
} from "@solana/kit";
import { z } from "zod";

export const DEMO_WALLET_ROLES = ["pyme1", "pyme2", "pyme3", "minera", "attester"] as const;
export type DemoWalletRole = (typeof DEMO_WALLET_ROLES)[number];

const DemoWalletSchema = z.object({
  role: z.enum(DEMO_WALLET_ROLES),
  publicKey: z.string().min(32).max(44),
  secretKey: z.string().min(80),
});
const DemoWalletsSchema = z.array(DemoWalletSchema).length(5);

export type DemoWallet = z.infer<typeof DemoWalletSchema>;

let cachedWallets: Record<DemoWalletRole, DemoWallet> | null | undefined;
const signerCache = new Map<DemoWalletRole, Promise<KeyPairSigner>>();

/** Parsea NEXT_PUBLIC_DEMO_WALLETS (solo Devnet). Devuelve null si falta o es inválida. */
export function getDemoWallets(): Record<DemoWalletRole, DemoWallet> | null {
  if (cachedWallets !== undefined) return cachedWallets;
  cachedWallets = null;
  const raw = process.env.NEXT_PUBLIC_DEMO_WALLETS;
  if (!raw) return null;
  try {
    const parsed = DemoWalletsSchema.parse(JSON.parse(raw));
    const byRole = Object.fromEntries(parsed.map((w) => [w.role, w])) as Record<
      DemoWalletRole,
      DemoWallet
    >;
    for (const role of DEMO_WALLET_ROLES) {
      const w = byRole[role];
      if (!w) return cachedWallets;
      const secretBytes = Uint8Array.from(getBase58Encoder().encode(w.secretKey));
      if (secretBytes.length !== 64) return cachedWallets;
    }
    cachedWallets = byRole;
  } catch {
    cachedWallets = null;
  }
  return cachedWallets;
}

export function getDemoWallet(role: string): DemoWallet | null {
  const wallets = getDemoWallets();
  if (!wallets || !(role in wallets)) return null;
  return wallets[role as DemoWalletRole];
}

/** Keypair burner del rol. Solo Devnet; la secret key ya es pública por diseño de la demo. */
export async function getDemoWalletSigner(role: string): Promise<KeyPairSigner> {
  const wallet = getDemoWallet(role);
  if (!wallet) {
    throw new Error(`No hay burner wallet configurada para el rol ${role}`);
  }
  const roleKey = wallet.role;
  let promise = signerCache.get(roleKey);
  if (!promise) {
    const bytes = Uint8Array.from(getBase58Encoder().encode(wallet.secretKey));
    promise = createKeyPairSignerFromBytes(bytes, true);
    signerCache.set(roleKey, promise);
  }
  const signer = await promise;
  if (signer.address !== wallet.publicKey) {
    throw new Error(`La secret key de ${role} no corresponde a su publicKey`);
  }
  return signer;
}
