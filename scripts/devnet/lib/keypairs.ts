import { existsSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { homedir } from "node:os";

import {
  address,
  createKeyPairSignerFromBytes,
  generateKeyPairSigner,
  getBase58Encoder,
  type Address,
  type KeyPairSigner,
} from "@solana/kit";

export function expandHome(path: string): string {
  if (path === "~") return homedir();
  if (path.startsWith("~/")) return resolve(homedir(), path.slice(2));
  return resolve(path);
}

export function solanaConfigPath(filename: string): string {
  return resolve(homedir(), ".config", "solana", filename);
}

/**
 * Resuelve una keypair por env con default en ~/.config/solana.
 * Nunca loguear el contenido del archivo: es una clave privada.
 */
export function keypairPathFromEnv(envName: string, defaultFilename: string): string {
  return expandHome(process.env[envName] ?? solanaConfigPath(defaultFilename));
}

/** Para el deployer se prefiere hacka-deployer.json, pero se cae a id.json si es lo único disponible. */
export function deployerKeypairPath(): string {
  if (process.env.DEPLOYER_KEYPAIR) return expandHome(process.env.DEPLOYER_KEYPAIR);
  const hacka = solanaConfigPath("hacka-deployer.json");
  if (existsSync(hacka)) return hacka;
  return solanaConfigPath("id.json");
}

function parseKeypairBytesJson(value: unknown, label: string): Uint8Array {
  if (!Array.isArray(value)) {
    throw new Error(`${label} debe ser un array JSON de 64 bytes`);
  }
  if (value.length !== 64) {
    throw new Error(`${label} debe tener 64 bytes (recibidos: ${value.length})`);
  }
  if (!value.every((byte) => Number.isInteger(byte) && byte >= 0 && byte <= 255)) {
    throw new Error(`${label} contiene bytes fuera de rango`);
  }
  return Uint8Array.from(value as number[]);
}

/** Decodifica un secreto base58 o JSON sin incluirlo jamás en errores/logs. */
export function parseSecretKey(secret: string, label: string): Uint8Array {
  const trimmed = secret.trim();
  try {
    if (trimmed.startsWith("[")) {
      return parseKeypairBytesJson(JSON.parse(trimmed), label);
    }
    const bytes = Uint8Array.from(getBase58Encoder().encode(trimmed));
    if (bytes.length !== 64) throw new Error("invalid length");
    return bytes;
  } catch {
    throw new Error(`${label} inválido: se espera una keypair de 64 bytes en base58 o JSON`);
  }
}

export async function createSignerFromSecret(secret: string, label: string): Promise<KeyPairSigner> {
  return createKeyPairSignerFromBytes(parseSecretKey(secret, label));
}

export async function loadKeypairSigner(path: string, label = "keypair"): Promise<KeyPairSigner> {
  const expanded = expandHome(path);
  if (!existsSync(expanded)) {
    throw new Error(`No existe ${label} en ${expanded}. Configurá la ruta por variable de entorno o generala antes.`);
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(readFileSync(expanded, "utf8"));
  } catch {
    throw new Error(`${label} en ${expanded} no es JSON válido`);
  }
  return createKeyPairSignerFromBytes(parseKeypairBytesJson(parsed, `${label} en ${expanded}`));
}

/** Exporta los 64 bytes (seed || pubkey) de una keypair generada como extractable. */
export async function exportKeypairBytes(signer: KeyPairSigner): Promise<Uint8Array> {
  if (!signer.keyPair.privateKey.extractable || !signer.keyPair.publicKey.extractable) {
    throw new Error("La keypair no es extractable; no se puede persistir");
  }
  const [privateKeyPkcs8, publicKeyRaw] = await Promise.all([
    crypto.subtle.exportKey("pkcs8", signer.keyPair.privateKey),
    crypto.subtle.exportKey("raw", signer.keyPair.publicKey),
  ]);
  const privateKeyBytes = new Uint8Array(privateKeyPkcs8).slice(16);
  const publicKeyBytes = new Uint8Array(publicKeyRaw);
  if (privateKeyBytes.length !== 32 || publicKeyBytes.length !== 32) {
    throw new Error("No se pudo exportar la keypair Ed25519 en formato Solana");
  }
  const bytes = new Uint8Array(64);
  bytes.set(privateKeyBytes, 0);
  bytes.set(publicKeyBytes, 32);
  return bytes;
}

export function writeKeypairBytes(path: string, bytes: Uint8Array): void {
  const expanded = expandHome(path);
  mkdirSync(dirname(expanded), { recursive: true });
  writeFileSync(expanded, `${JSON.stringify(Array.from(bytes))}\n`, {
    encoding: "utf8",
    flag: "wx",
    mode: 0o600,
  });
}

export type LoadedOrCreatedKeypair = {
  signer: KeyPairSigner;
  path: string;
  created: boolean;
};

/** Carga una keypair o la genera en disco si no existe. Jamás sobrescribe una existente. */
export async function loadOrCreateKeypair(path: string, label: string): Promise<LoadedOrCreatedKeypair> {
  const expanded = expandHome(path);
  if (existsSync(expanded)) {
    return { signer: await loadKeypairSigner(expanded, label), path: expanded, created: false };
  }
  const signer = await generateKeyPairSigner(true);
  const bytes = await exportKeypairBytes(signer);
  writeKeypairBytes(expanded, bytes);
  return { signer, path: expanded, created: true };
}

export function asAddress(value: string, label: string): Address {
  try {
    return address(value);
  } catch {
    throw new Error(`${label} no es una pubkey base58 válida`);
  }
}
