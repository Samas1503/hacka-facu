import { existsSync, readFileSync } from "node:fs";

import { createKeyPairSignerFromBytes, generateKeyPairSigner, type Address, type KeyPairSigner } from "@solana/kit";

import { asAddress, exportKeypairBytes } from "./keypairs";
import { ensureOutDir, outFile, writeJsonAtomic } from "./utils";

export const DEMO_ROLES = ["pyme1", "pyme2", "pyme3", "minera", "attester"] as const;
export type DemoRole = (typeof DEMO_ROLES)[number];

export type DemoWalletsFile = {
  pyme1: string;
  pyme2: string;
  pyme3: string;
  minera: string;
  attester: string;
  createdAt?: string;
  cluster?: string;
  /** Secretos burner de Devnet. Este archivo completo vive en out/ y está gitignored. */
  secretKeys?: Partial<Record<DemoRole, number[]>>;
};

export type DemoWallets = Record<DemoRole, Address>;

export function demoWalletsPath(): string {
  return process.env.DEMO_WALLETS_FILE ? process.env.DEMO_WALLETS_FILE : outFile("demo-wallets.json");
}

function validateDemoWalletsFile(raw: unknown, path: string): DemoWalletsFile {
  if (!raw || typeof raw !== "object") {
    throw new Error(`${path} no contiene un objeto JSON válido`);
  }
  const file = raw as DemoWalletsFile;
  for (const role of DEMO_ROLES) {
    if (typeof file[role] !== "string" || file[role].length === 0) {
      throw new Error(`${path} no tiene la pubkey de ${role}`);
    }
    asAddress(file[role], `${role} en ${path}`);
  }
  if (file.secretKeys) {
    for (const role of DEMO_ROLES) {
      const bytes = file.secretKeys[role];
      if (bytes !== undefined && (!Array.isArray(bytes) || bytes.length !== 64)) {
        throw new Error(`${path}: secretKeys.${role} debe ser un array de 64 bytes`);
      }
    }
  }
  return file;
}

export function readDemoWalletsFile(path = demoWalletsPath()): DemoWalletsFile {
  if (!existsSync(path)) {
    throw new Error(`No existe ${path}. Corré fund-wallets.ts para generar las burner wallets.`);
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(readFileSync(path, "utf8"));
  } catch {
    throw new Error(`${path} no es JSON válido`);
  }
  return validateDemoWalletsFile(parsed, path);
}

export function publicWallets(file: DemoWalletsFile): DemoWallets {
  return {
    pyme1: asAddress(file.pyme1, "pyme1"),
    pyme2: asAddress(file.pyme2, "pyme2"),
    pyme3: asAddress(file.pyme3, "pyme3"),
    minera: asAddress(file.minera, "minera"),
    attester: asAddress(file.attester, "attester"),
  };
}

export async function generateDemoWalletsFileIfMissing(path = demoWalletsPath()): Promise<{
  file: DemoWalletsFile;
  wallets: DemoWallets;
  created: boolean;
}> {
  ensureOutDir();
  if (existsSync(path)) {
    const file = readDemoWalletsFile(path);
    return { file, wallets: publicWallets(file), created: false };
  }

  const secretKeys: Partial<Record<DemoRole, number[]>> = {};
  const pubkeys = {} as Record<DemoRole, string>;
  for (const role of DEMO_ROLES) {
    const signer = await generateKeyPairSigner(true);
    const bytes = await exportKeypairBytes(signer);
    pubkeys[role] = signer.address;
    secretKeys[role] = Array.from(bytes);
  }

  const file: DemoWalletsFile = {
    ...pubkeys,
    createdAt: new Date().toISOString(),
    cluster: "devnet",
    secretKeys,
  };
  writeJsonAtomic(path, file, 0o600);
  return { file, wallets: publicWallets(file), created: true };
}

export async function loadDemoWalletSigners(file: DemoWalletsFile): Promise<Record<DemoRole, KeyPairSigner>> {
  const wallets = publicWallets(file);
  const result = {} as Record<DemoRole, KeyPairSigner>;
  for (const role of DEMO_ROLES) {
    const secret = file.secretKeys?.[role];
    if (!secret) {
      throw new Error(
        "demo-wallets.json no tiene secretKeys; e2e-demo necesita las keypairs burner. " +
          "Si el archivo venía solo con pubkeys, movelo y volvé a correr fund-wallets.ts para regenerarlo.",
      );
    }
    const signer = await createKeyPairSignerFromBytes(Uint8Array.from(secret));
    if (signer.address !== wallets[role]) {
      throw new Error(`demo-wallets.json: secretKeys.${role} no corresponde a la pubkey pública ${wallets[role]}`);
    }
    result[role] = signer;
  }
  return result;
}
