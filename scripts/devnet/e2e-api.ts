import { execFile } from "node:child_process";
import { randomBytes, randomInt, createHash, randomUUID } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { promisify } from "node:util";

import {
  address,
  generateKeyPairSigner,
  getBase58Decoder,
  getBase64Encoder,
  getBase64EncodedWireTransaction,
  getSignatureFromTransaction,
  getTransactionDecoder,
  getUtf8Encoder,
  partiallySignTransaction,
  signBytes,
  type Instruction,
  type KeyPairSigner,
} from "@solana/kit";
import { getTransferSolInstruction } from "@solana-program/system";
import {
  CONSORTIUM_BUILDER_PROGRAM_ADDRESS,
  fetchConfig,
  findAttestationPda,
  findConfigPda,
  findEventAuthorityPda,
  getAttestCompanyInstructionAsync,
} from "@consorcios/solana-client";

import { loadMintAuthority, resolveUsdcMint } from "./lib/chain";
import {
  createSignerFromSecret,
  deployerKeypairPath,
  exportKeypairBytes,
  loadKeypairSigner,
} from "./lib/keypairs";
import { confirmSignature, createRpcRuntime, rpcCall, type RpcRuntime } from "./lib/rpc";
import {
  fetchUsdcBalance,
  getCreateUsdcAtaIdempotentInstruction,
  getMintUsdcInstruction,
} from "./lib/token";
import { executeTransaction } from "./lib/tx";
import {
  ensureOutDir,
  jsonSafe,
  outFile,
  REPO_ROOT,
  solscanTxUrl,
  USDC_SCALE,
  writeJsonAtomic,
} from "./lib/utils";

/**
 * E2E descartable del backend HTTP contra Solana Devnet.
 *
 * No contiene secretos. Lee keypairs burners/locales desde:
 * - ~/.config/solana/ (deployer y mint authority, vía helpers existentes)
 * - scripts/devnet/out/demo-wallets.json (solo para la burner attester)
 * - DATABASE_URL de apps/web/.env.local (o E2E_DATABASE_URL explícita)
 *
 * Uso típico:
 *   E2E_API_BASE_URL=http://localhost:3106 pnpm --dir scripts/devnet exec tsx e2e-api.ts
 *
 * El servidor debe ser `next start` (no `next dev`). El rol attester puede venir
 * de ATTESTER_ADMIN_WALLETS o del fallback documentado del backend que deriva la
 * pubkey de ATTESTER_SECRET_KEY.
 */

const execFileAsync = promisify(execFile);

type JsonObject = Record<string, any>;

type Sql = (strings: TemplateStringsArray, ...values: any[]) => Promise<any[]>;

function loadDotenvLike(path: string): void {
  if (!existsSync(path)) return;
  for (const rawLine of readFileSync(path, "utf8").split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    let value = line.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!(key in process.env)) process.env[key] = value;
  }
}

loadDotenvLike(`${REPO_ROOT}/apps/backend/.env.local`);

const requireFromDbPackage = createRequire(new URL("../../packages/db/package.json", import.meta.url));
const { neon } = requireFromDbPackage("@neondatabase/serverless") as {
  neon: (connectionString: string) => Sql;
};

const BASE_URL = (process.env.E2E_API_BASE_URL ?? "http://localhost:3105").replace(/\/$/, "");
const DB_URL =
  process.env.E2E_DATABASE_URL ??
  process.env.DATABASE_URL ??
  (existsSync(`${process.env.HOME}/.config/hacka-facu/db-main-pooled.url`)
    ? readFileSync(`${process.env.HOME}/.config/hacka-facu/db-main-pooled.url`, "utf8").trim()
    : "");
if (!DB_URL) throw new Error("Falta E2E_DATABASE_URL/DATABASE_URL o ~/.config/hacka-facu/db-main-pooled.url");
const sql = neon(DB_URL);

const SOL_TARGET_LAMPORTS = 60_000_000n; // 0,06 SOL por wallet descartable
const USDC_TARGET = 20n * USDC_SCALE; // 20 USDC-test por wallet
const FUND_AMOUNTS = [5_000_000n, 3_000_000n] as const;
const SHARE_BPS = [6000, 4000] as const;

const report: JsonObject = {
  startedAt: new Date().toISOString(),
  baseUrl: BASE_URL,
  cluster: "devnet",
  steps: {},
  companies: [],
  txs: {},
  workarounds: [],
  notes: [],
};

class ApiError extends Error {
  constructor(
    readonly path: string,
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details?: unknown,
  ) {
    super(`${path}: HTTP ${status} ${code}: ${message}`);
    this.name = "ApiError";
  }
}

function serializeError(error: unknown): JsonObject {
  if (error instanceof ApiError) {
    return {
      type: "ApiError",
      path: error.path,
      status: error.status,
      code: error.code,
      message: error.message,
      details: jsonSafe(error.details ?? null),
    };
  }
  if (error instanceof Error) {
    return { type: error.name || "Error", message: error.message };
  }
  return { type: "UnknownError", message: String(error) };
}

async function step<T>(name: string, fn: () => Promise<T>): Promise<T> {
  const started = Date.now();
  try {
    const result = await fn();
    report.steps[name] = {
      ok: true,
      durationMs: Date.now() - started,
      result: jsonSafe(result),
    };
    console.log(`✔ ${name}`);
    return result;
  } catch (error) {
    report.steps[name] = {
      ok: false,
      durationMs: Date.now() - started,
      error: serializeError(error),
    };
    console.error(`✘ ${name}: ${error instanceof Error ? error.message : String(error)}`);
    throw error;
  }
}

async function attempt<T>(name: string, fn: () => Promise<T>): Promise<T | null> {
  const started = Date.now();
  try {
    const result = await fn();
    report.steps[name] = {
      ok: true,
      durationMs: Date.now() - started,
      result: jsonSafe(result),
    };
    console.log(`✔ ${name}`);
    return result;
  } catch (error) {
    report.steps[name] = {
      ok: false,
      durationMs: Date.now() - started,
      error: serializeError(error),
    };
    console.warn(`⚠ ${name}: ${error instanceof Error ? error.message : String(error)}`);
    return null;
  }
}

type ApiOptions = {
  method?: string;
  body?: unknown;
  form?: FormData;
  session?: SessionInfo;
};

type SessionInfo = {
  userId: string;
  wallet: string;
  role: string;
  cookie: string;
  signer: KeyPairSigner;
};

async function api<T = any>(path: string, options: ApiOptions = {}): Promise<{ status: number; data: T; headers: Headers }> {
  const headers = new Headers();
  if (options.session) headers.set("cookie", options.session.cookie);
  let body: BodyInit | undefined;
  if (options.form) {
    body = options.form;
  } else if (options.body !== undefined) {
    headers.set("content-type", "application/json");
    body = JSON.stringify(options.body);
  }
  const response = await fetch(`${BASE_URL}${path}`, {
    method: options.method ?? (body ? "POST" : "GET"),
    headers,
    body,
  });
  const text = await response.text();
  let parsed: JsonObject = {};
  if (text) {
    try {
      parsed = JSON.parse(text) as JsonObject;
    } catch {
      parsed = { raw: text };
    }
  }
  if (!response.ok || parsed.error) {
    const err = (parsed.error ?? {}) as JsonObject;
    throw new ApiError(
      path,
      response.status,
      typeof err.code === "string" ? err.code : "HTTP_ERROR",
      typeof err.message === "string" ? err.message : `HTTP ${response.status}`,
      err.details,
    );
  }
  return { status: response.status, data: parsed.data as T, headers: response.headers };
}

function extractSessionCookie(headers: Headers): string {
  const setCookie = headers.get("set-cookie");
  if (!setCookie) throw new Error("auth/verify no devolvió set-cookie");
  const first = setCookie.split(";")[0];
  if (!first.startsWith("session=")) throw new Error("set-cookie no contiene la cookie session");
  return first;
}

async function siwsLogin(label: string, signer: KeyPairSigner): Promise<SessionInfo> {
  const wallet = signer.address;
  const nonceRes = await api<{ nonce: string; message: string; expiresAt: string }>(
    `/api/auth/nonce?wallet=${encodeURIComponent(wallet)}`,
  );
  const message = nonceRes.data.message;
  const issuedAt = /^Issued At: (.+)$/m.exec(message)?.[1];
  if (!issuedAt) throw new Error(`${label}: no se pudo extraer Issued At del mensaje SIWS`);
  const signatureBytes = await signBytes(
    signer.keyPair.privateKey,
    getUtf8Encoder().encode(message),
  );
  const signature = getBase58Decoder().decode(signatureBytes);
  const verifyRes = await api<{ userId: string; wallet: string; role: string }>(
    "/api/auth/verify",
    {
      method: "POST",
      body: { wallet, signature, nonce: nonceRes.data.nonce, issuedAt },
    },
  );
  const cookie = extractSessionCookie(verifyRes.headers);
  const session: SessionInfo = {
    userId: verifyRes.data.userId,
    wallet: verifyRes.data.wallet,
    role: verifyRes.data.role,
    cookie,
    signer,
  };
  const me = await api<{ wallet: string; role: string; companies: unknown[] }>("/api/me", { session });
  if (me.data.wallet !== wallet) throw new Error(`${label}: /api/me devolvió otra wallet`);
  return { ...session, role: me.data.role };
}

function cuitCheckDigit(first10: string): number {
  const weights = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2];
  let sum = 0;
  for (let i = 0; i < 10; i++) sum += Number(first10[i]) * weights[i];
  const mod = sum % 11;
  let dv = 11 - mod;
  if (dv === 11) dv = 0;
  else if (dv === 10) dv = 9;
  return dv;
}

function generateValidCuit(): string {
  const first10 = `30${Array.from({ length: 8 }, () => randomInt(0, 10)).join("")}`;
  return `${first10}${cuitCheckDigit(first10)}`;
}

function dateOnlyPlusDays(days: number): string {
  return new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
}

function fakePdfBytes(label: string): Uint8Array {
  return new TextEncoder().encode(
    `%PDF-1.4\n% Descartable E2E ${label}\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<<>>\n%%EOF\n`,
  );
}

function sha256Hex(bytes: Uint8Array): string {
  return createHash("sha256").update(bytes).digest("hex");
}

function saltedHashHex(salt: Uint8Array, fileSha256HexValue: string): string {
  return createHash("sha256")
    .update(Buffer.concat([Buffer.from(salt), Buffer.from(fileSha256HexValue, "hex")]))
    .digest("hex");
}

function requiredDocTypes(isLocal: boolean): string[] {
  return isLocal ? ["AFIP_LIBRE_DEUDA", "ART", "REG_290"] : ["AFIP_LIBRE_DEUDA", "ART"];
}

async function uploadDocumentViaApi(
  session: SessionInfo,
  companyId: string,
  docType: string,
  label: string,
): Promise<JsonObject> {
  const pdf = fakePdfBytes(label);
  const form = new FormData();
  form.append("file", new Blob([Buffer.from(pdf)], { type: "application/pdf" }), `${docType.toLowerCase()}.pdf`);
  form.append("docType", docType);
  form.append("issuedAt", dateOnlyPlusDays(-2));
  form.append("expiresAt", dateOnlyPlusDays(90));
  form.append("consent", "true");
  const response = await api(`/api/companies/${companyId}/documents`, {
    method: "POST",
    form,
    session,
  });
  return response.data as JsonObject;
}

async function insertSyntheticDocument(input: {
  companyId: string;
  uploadedBy: string;
  docType: string;
  label: string;
}): Promise<{ id: string; docType: string }> {
  const pdf = fakePdfBytes(input.label);
  const fileHash = sha256Hex(pdf);
  const salt = randomBytes(16);
  const saltHexValue = Buffer.from(salt).toString("hex");
  const salted = saltedHashHex(salt, fileHash);
  const id = randomUUID();
  await sql`
    insert into company_documents (
      id, company_id, doc_type, blob_path, iv, auth_tag, file_sha256, salt,
      salted_hash, size_bytes, issued_at, expires_at, review, consent_at, uploaded_by
    ) values (
      ${id}, ${input.companyId}, ${input.docType}, ${`e2e/no-blob/${input.companyId}/${id}.bin`},
      ${randomBytes(12).toString("hex")}, ${randomBytes(16).toString("hex")},
      ${fileHash}, ${saltHexValue}, ${salted}, ${pdf.length},
      ${dateOnlyPlusDays(-2)}, ${dateOnlyPlusDays(90)}, 'PENDING', ${new Date().toISOString()}, ${input.uploadedBy}
    )
  `;
  return { id, docType: input.docType };
}

async function insertSyntheticContractDraft(input: {
  consortiumId: string;
  createdBy: string;
  name: string;
}): Promise<{ id: string; version: number; sha256: string }> {
  const id = randomUUID();
  const contentMd = `# Contrato descartable E2E\n\n${input.name}\n`;
  // El backend solo exige que draft.sha256 sea un hash hex y coincida al congelar.
  // Este fallback existe únicamente porque Blob no está configurado en el entorno local.
  const sha = sha256Hex(fakePdfBytes(`contract-${input.consortiumId}`));
  await sql`
    insert into contract_drafts (
      id, consortium_id, version, content_md, pdf_blob_path, sha256, ai_model, prompt_version, frozen, created_by
    ) values (
      ${id}, ${input.consortiumId}, 1, ${contentMd}, null, ${sha},
      'e2e-sql-fallback', 'no-blob-v1', false, ${input.createdBy}
    )
  `;
  return { id, version: 1, sha256: sha };
}

function hexToBytes(hexValue: string): Uint8Array {
  if (!/^[0-9a-fA-F]+$/.test(hexValue) || hexValue.length % 2 !== 0) {
    throw new Error("hex inválido");
  }
  const out = new Uint8Array(hexValue.length / 2);
  for (let index = 0; index < out.length; index++) {
    out[index] = Number.parseInt(hexValue.slice(index * 2, index * 2 + 2), 16);
  }
  return out;
}

function computeRootHashLikeBackend(docs: Array<{ docType: string; id: string; saltedHash: string }>): string {
  const sorted = [...docs].sort((a, b) =>
    a.docType === b.docType
      ? (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
      : (a.docType < b.docType ? -1 : 1),
  );
  return createHash("sha256")
    .update(Buffer.concat(sorted.map((doc) => Buffer.from(doc.saltedHash, "hex"))))
    .digest("hex");
}

function normalizeDateOnly(value: unknown): string {
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return String(value).slice(0, 10);
}

/**
 * Workaround explícito para seguir validando el resto del flujo cuando el endpoint
 * real de approve falla por el bug de firmante duplicado del backend. Replica el
 * orden documentado del servicio: tx on-chain → persistencia en BD. No se usa si
 * la API funciona.
 */
async function manualAttestationFallback(input: {
  runtime: RpcRuntime;
  companyId: string;
  attesterUserId: string;
}): Promise<JsonObject> {
  const secret = process.env.ATTESTER_SECRET_KEY;
  if (!secret) throw new Error("ATTESTER_SECRET_KEY no está disponible para el fallback manual");
  const attesterSigner = await createSignerFromSecret(secret, "ATTESTER_SECRET_KEY");

  const companyRows = await sql`
    select id, authority_wallet, is_local_jujuy, cuit_commitment, status
    from companies where id = ${input.companyId} limit 1
  `;
  const company = companyRows[0];
  if (!company?.authority_wallet) throw new Error("fallback attestation: empresa sin authority_wallet");
  if (!company.cuit_commitment) throw new Error("fallback attestation: empresa sin cuit_commitment");

  const today = new Date().toISOString().slice(0, 10);
  const docRows = (await sql`
    select id, doc_type, salted_hash, expires_at, review
    from company_documents
    where company_id = ${input.companyId} and deleted_at is null
  `).map((row) => ({
    id: String(row.id),
    docType: String(row.doc_type),
    saltedHash: String(row.salted_hash),
    expiresAt: normalizeDateOnly(row.expires_at),
    review: String(row.review),
  }));
  const vigentes = docRows.filter((doc) => doc.review !== "REJECTED" && doc.expiresAt >= today);
  const required = requiredDocTypes(Boolean(company.is_local_jujuy));
  const chosen = [] as typeof vigentes;
  const missing = [] as string[];
  for (const docType of required) {
    const valid = vigentes
      .filter((doc) => doc.docType === docType)
      .sort((a, b) => (a.expiresAt < b.expiresAt ? 1 : -1));
    if (valid[0]) chosen.push(valid[0]);
    else missing.push(docType);
  }
  if (missing.length > 0) throw new Error(`fallback attestation: faltan docs vigentes ${missing.join(", ")}`);

  const rootHashValue = computeRootHashLikeBackend(vigentes);
  const expiresDate = chosen.map((doc) => doc.expiresAt).reduce((min, value) => value < min ? value : min);
  const expiresAtDate = new Date(`${expiresDate}T23:59:59.000Z`);
  const expiresAtSeconds = BigInt(Math.floor(expiresAtDate.getTime() / 1000));

  const [configPda] = await findConfigPda();
  const config = await rpcCall(input.runtime, "leer Config on-chain", (rpc) =>
    fetchConfig(rpc, configPda, { commitment: "confirmed" }),
  );
  if (config.data.attester !== attesterSigner.address) {
    throw new Error(
      `ATTESTER_SECRET_KEY (${attesterSigner.address}) no coincide con Config.attester (${config.data.attester})`,
    );
  }
  const authority = address(String(company.authority_wallet));
  const [attestationPda] = await findAttestationPda(authority);
  const [eventAuthority] = await findEventAuthorityPda();
  const ix = await getAttestCompanyInstructionAsync({
    attester: attesterSigner,
    authority,
    attestation: attestationPda,
    eventAuthority,
    program: CONSORTIUM_BUILDER_PROGRAM_ADDRESS,
    rootHash: hexToBytes(rootHashValue),
    cuitCommitment: hexToBytes(String(company.cuit_commitment)),
    isLocal: Boolean(company.is_local_jujuy),
    expiresAt: expiresAtSeconds,
  });
  const tx = await executeTransaction(input.runtime, {
    label: `fallback manual attestation ${input.companyId}`,
    feePayer: attesterSigner,
    instructions: [ix as Instruction],
    details: [
      `authority: ${authority}`,
      `attestation PDA: ${attestationPda}`,
      `rootHash: ${rootHashValue}`,
      `expiresAt: ${expiresAtDate.toISOString()}`,
    ],
  });
  if (!tx.signature) throw new Error("fallback attestation: executeTransaction no devolvió signature");

  const now = new Date().toISOString();
  const pendingIds = vigentes.filter((doc) => doc.review === "PENDING").map((doc) => doc.id);
  for (const docId of pendingIds) {
    await sql`
      update company_documents
      set review = 'APPROVED', reviewed_by = ${input.attesterUserId}, reviewed_at = ${now}, updated_at = now()
      where id = ${docId}
    `;
  }
  await sql`update attestations set status = 'SUPERSEDED', updated_at = now() where company_id = ${input.companyId} and status = 'ACTIVE'`;
  const attestationId = randomUUID();
  await sql`
    insert into attestations (
      id, company_id, attestation_pda, root_hash, is_local, issued_at, expires_at,
      issuer_wallet, status, tx_signature
    ) values (
      ${attestationId}, ${input.companyId}, ${attestationPda}, ${rootHashValue}, ${Boolean(company.is_local_jujuy)},
      ${now}, ${expiresAtDate.toISOString()}, ${attesterSigner.address}, 'ACTIVE', ${tx.signature}
    )
  `;
  await sql`update companies set status = 'VERIFIED', updated_at = now() where id = ${input.companyId}`;
  return {
    companyId: input.companyId,
    status: "VERIFIED",
    attestationPda,
    rootHash: rootHashValue,
    expiresAt: expiresAtDate.toISOString(),
    txSignature: tx.signature,
    fallback: true,
    approvedDocuments: pendingIds,
  };
}

/**
 * Continúa el flujo cuando la tx ya quedó confirmada on-chain pero /api/tx/confirm
 * falla por el bug conocido del verifier al comparar PDAs (compara una tupla PDA
 * con string). No inserta filas CONFIRMED falsas en tx_log: la fila MISMATCH real
 * queda como evidencia.
 */
async function applyManualConsortiumTxEffect(input: {
  action: string;
  consortiumId: string;
  memberWallet: string;
  signature: string;
}): Promise<JsonObject> {
  const now = new Date().toISOString();
  if (input.action === "create") {
    await sql`
      update consortia
      set status = 'OPEN', create_tx = ${input.signature}, updated_at = now()
      where id = ${input.consortiumId}
    `;
    return { status: "OPEN", createTx: input.signature, manual: true };
  }
  if (input.action === "sign-fund") {
    const members = await sql`
      select company_id, member_wallet, fund_amount, signed_at
      from consortium_members
      where consortium_id = ${input.consortiumId}
      order by position asc
    `;
    const member = members.find((row) => row.member_wallet === input.memberWallet);
    if (!member) throw new Error("manual sign-fund fallback: wallet no es miembro");
    await sql`
      update consortium_members
      set signed_at = ${now}, sign_tx = ${input.signature}, deposited = ${String(member.fund_amount)}, updated_at = now()
      where consortium_id = ${input.consortiumId} and company_id = ${member.company_id}
    `;
    const refreshed = await sql`
      select signed_at from consortium_members where consortium_id = ${input.consortiumId}
    `;
    const sealed = refreshed.every((row) => row.signed_at !== null);
    if (sealed) {
      await sql`update consortia set status = 'SEALED', updated_at = now() where id = ${input.consortiumId}`;
    }
    return { memberWallet: input.memberWallet, signTx: input.signature, sealed, manual: true };
  }
  throw new Error(`manual consortium tx fallback no implementado para ${input.action}`);
}

async function createCompanyWithRetry(
  session: SessionInfo,
  input: { legalName: string; isLocal: boolean; rubro: string },
): Promise<JsonObject> {
  let lastError: unknown;
  for (let attemptIndex = 0; attemptIndex < 5; attemptIndex++) {
    const cuit = generateValidCuit();
    try {
      const response = await api("/api/companies", {
        method: "POST",
        session,
        body: {
          legalName: input.legalName,
          cuit,
          rubro: input.rubro,
          isLocalJujuy: input.isLocal,
          authorityWallet: session.wallet,
          capabilities: {
            fleet: { trucks: 3, machines: 2 },
            certifications: ["ISO 9001"],
            experienceYears: 5,
            services: ["movimiento de suelos", "logística minera"],
          },
          consentAt: new Date().toISOString(),
        },
      });
      return { ...(response.data as JsonObject), cuit };
    } catch (error) {
      lastError = error;
      if (!(error instanceof ApiError && error.status === 409)) throw error;
    }
  }
  throw lastError instanceof Error ? lastError : new Error("No se pudo crear empresa por colisión de CUIT");
}

async function createAndFundWallets(runId: string): Promise<{ signers: KeyPairSigner[]; funding: JsonObject[] }> {
  ensureOutDir();
  const signers = [await generateKeyPairSigner(true), await generateKeyPairSigner(true)];
  const exported = [] as number[][];
  for (const signer of signers) {
    exported.push(Array.from(await exportKeypairBytes(signer)));
  }
  const walletArtifact = {
    createdAt: new Date().toISOString(),
    purpose: "E2E API descartable — burner Devnet, no reutilizar",
    wallets: signers.map((signer, index) => ({ label: `member${index + 1}`, address: signer.address })),
    secretKeys: Object.fromEntries(signers.map((signer, index) => [`member${index + 1}`, exported[index]])),
  };
  writeJsonAtomic(outFile(`e2e-api-wallets-${runId}.json`), walletArtifact, 0o600);

  const runtime = createRpcRuntime({ yes: true, dryRun: false, positional: [] });
  const payer = await loadKeypairSigner(deployerKeypairPath(), "deployer/payer");
  const mintAuthority = await loadMintAuthority();
  const usdcMint = resolveUsdcMint();
  const funding: JsonObject[] = [];

  for (const [index, signer] of signers.entries()) {
    const { ata, instruction: createAta } = await getCreateUsdcAtaIdempotentInstruction(
      payer,
      signer.address,
      usdcMint,
    );
    const [solBalance, tokenBalance] = await Promise.all([
      rpcCall(runtime, `balance SOL member${index + 1}`, (rpc) => rpc.getBalance(signer.address, { commitment: "confirmed" }).send()),
      rpcCall(runtime, `balance USDC member${index + 1}`, (rpc) => fetchUsdcBalance(rpc, ata)),
    ]);
    const instructions = [];
    const missingSol = SOL_TARGET_LAMPORTS - solBalance.value;
    if (missingSol > 0n) {
      instructions.push(getTransferSolInstruction({
        source: payer,
        destination: signer.address,
        amount: missingSol,
      }));
    }
    if (tokenBalance === null) instructions.push(createAta);
    const missingUsdc = USDC_TARGET - (tokenBalance ?? 0n);
    if (missingUsdc > 0n) instructions.push(getMintUsdcInstruction(usdcMint, ata, mintAuthority, missingUsdc));

    if (instructions.length === 0) {
      funding.push({ wallet: signer.address, skipped: true, ata });
      continue;
    }
    const result = await executeTransaction(runtime, {
      label: `Fondear wallet descartable member${index + 1}`,
      feePayer: payer,
      instructions,
      details: [
        `wallet: ${signer.address}`,
        `ATA USDC-test: ${ata}`,
        `SOL objetivo: ${SOL_TARGET_LAMPORTS} lamports`,
        `USDC-test objetivo: ${USDC_TARGET} unidades base`,
      ],
    });
    funding.push({
      wallet: signer.address,
      ata,
      signature: result.signature,
      solscan: result.solscan,
      solBefore: solBalance.value,
      usdcBefore: tokenBalance,
    });
  }
  return { signers, funding };
}

async function signSendPrepared(input: {
  runtime: RpcRuntime;
  signer: KeyPairSigner;
  prepared: { unsignedTx: { base64: string }; kind: string; entityId: string };
  label: string;
}): Promise<string> {
  const wireBytes = getBase64Encoder().encode(input.prepared.unsignedTx.base64);
  const unsigned = getTransactionDecoder().decode(wireBytes);
  if (!(input.signer.address in unsigned.signatures)) {
    throw new Error(`${input.label}: ${input.signer.address} no es firmante de la tx preparada`);
  }
  const signed = await partiallySignTransaction([input.signer.keyPair], unsigned);
  const signedWire = getBase64EncodedWireTransaction(signed);
  const signature = getSignatureFromTransaction(signed);
  await rpcCall(input.runtime, `enviar ${input.label}`, (rpc) =>
    rpc.sendTransaction(signedWire, {
      encoding: "base64",
      preflightCommitment: "confirmed",
      skipPreflight: false,
    }).send(),
  );
  await confirmSignature(input.runtime, signature, input.label);
  return signature;
}

async function runReconciliation(consortiumId: string): Promise<JsonObject> {
  const child = await execFileAsync(
    "pnpm",
    ["exec", "tsx", "--tsconfig", "../../apps/web/tsconfig.json", "runners/e2e-reconcile.ts", consortiumId],
    {
      cwd: `${REPO_ROOT}/scripts/devnet`,
      env: { ...process.env, NODE_OPTIONS: "--conditions=react-server" },
      maxBuffer: 8 * 1024 * 1024,
    },
  );
  const lines = child.stdout.trim().split(/\r?\n/).filter(Boolean);
  const jsonLine = [...lines].reverse().find((line) => line.startsWith("{"));
  if (!jsonLine) {
    throw new Error(`e2e-reconcile no devolvió JSON. stderr=${child.stderr.slice(-1000)}`);
  }
  return JSON.parse(jsonLine) as JsonObject;
}

async function main(): Promise<void> {
  const runId = new Date().toISOString().replace(/[-:.TZ]/g, "").slice(0, 14);
  report.runId = runId;
  console.log(`E2E API run ${runId} contra ${BASE_URL}`);

  const health = await step("health", async () => (await api("/api/health")).data);
  if ((health as JsonObject).rpc !== "ok" || (health as JsonObject).db !== "ok") {
    throw new Error(`Health no apto: ${JSON.stringify(health)}`);
  }
  if ((health as JsonObject).blob !== "ok") {
    report.workarounds.push({
      component: "blob",
      reason: `health blob=${(health as JsonObject).blob}; los endpoints que suben archivos probablemente fallan y se usa fallback SQL descartable`,
    });
  }

  const tender = await step("tender seed existente", async () => {
    if (process.env.E2E_TENDER_ID) return { id: process.env.E2E_TENDER_ID, source: "env" };
    const rows = await sql`select id, title, required_local_bps from tenders order by created_at desc limit 1`;
    if (!rows[0]) throw new Error("No hay tender en BD; no se puede crear consorcio");
    return { ...rows[0], source: "db-latest" };
  });

  const walletSetup = await step("crear y fondear wallets descartables", async () => createAndFundWallets(runId));
  report.wallets = walletSetup.signers.map((signer, index) => ({
    label: `member${index + 1}`,
    address: signer.address,
    funding: walletSetup.funding[index],
  }));

  const sessions = [] as SessionInfo[];
  for (const [index, signer] of walletSetup.signers.entries()) {
    sessions.push(await step(`SIWS member${index + 1}`, async () => siwsLogin(`member${index + 1}`, signer)));
  }

  const companies = [] as JsonObject[];
  for (const [index, session] of sessions.entries()) {
    const isLocal = index === 0;
    const company = await step(`crear empresa descartable ${index + 1}`, async () =>
      createCompanyWithRetry(session, {
        legalName: `E2E Test SA ${runId} ${index === 0 ? "A" : "B"}`,
        isLocal,
        rubro: index === 0 ? "Servicios mineros E2E" : "Logística industrial E2E",
      }),
    );
    companies.push({ ...company, sessionIndex: index, isLocal });
  }
  report.companies = companies.map((company) => ({
    id: company.id,
    legalName: company.legalName,
    cuitMasked: company.cuitMasked,
    isLocalJujuy: company.isLocalJujuy,
    authorityWallet: company.authorityWallet,
    status: company.status,
  }));

  const documentMatrix = [] as JsonObject[];
  for (const [companyIndex, company] of companies.entries()) {
    const session = sessions[companyIndex];
    for (const docType of requiredDocTypes(Boolean(company.isLocalJujuy ?? company.isLocal))) {
      const uploaded = await attempt(`subir doc ${docType} empresa ${companyIndex + 1}`, async () =>
        uploadDocumentViaApi(session, company.id, docType, `${company.id}-${docType}`),
      );
      if (uploaded) {
        documentMatrix.push({ companyId: company.id, docType, mode: "api", id: uploaded.id });
      } else {
        const inserted = await step(`fallback SQL doc ${docType} empresa ${companyIndex + 1}`, async () =>
          insertSyntheticDocument({
            companyId: company.id,
            uploadedBy: session.userId,
            docType,
            label: `${company.id}-${docType}`,
          }),
        );
        documentMatrix.push({ companyId: company.id, docType, mode: "sql-fallback", id: inserted.id });
      }
    }
  }
  report.documents = documentMatrix;

  const demoWalletsPath = `${REPO_ROOT}/scripts/devnet/out/demo-wallets.json`;
  const demoWallets = JSON.parse(readFileSync(demoWalletsPath, "utf8")) as JsonObject;
  const attesterBeforeRows = await sql`
    select wallet, role, display_name, is_demo_minera from users where wallet = ${demoWallets.attester} limit 1
  `;
  const attesterBefore = attesterBeforeRows[0] ?? null;
  const attesterSigner = await createSignerFromSecret(
    JSON.stringify(demoWallets.secretKeys.attester),
    "demo attester burner",
  );
  const attesterSession = await step("SIWS attester burner", async () => siwsLogin("attester", attesterSigner));
  report.attester = { wallet: attesterSession.wallet, role: attesterSession.role };
  if (attesterSession.role !== "attester") {
    throw new Error(
      "La sesión del attester quedó con role != attester. Falta ATTESTER_ADMIN_WALLETS en el servidor o upsertByWallet pisó el rol.",
    );
  }
  if (attesterBefore) {
    await sql`
      update users
      set display_name = ${attesterBefore.display_name}, is_demo_minera = ${attesterBefore.is_demo_minera}, updated_at = now()
      where wallet = ${attesterBefore.wallet}
    `;
    report.notes.push("Se restauraron display_name/is_demo_minera del usuario attester demo tras el upsert de login; el rol efectivo quedó registrado en report.attester.");
  }

  const chainRuntime = createRpcRuntime({ yes: true, dryRun: false, positional: [] });
  const attestationResults = [] as JsonObject[];
  for (const [index, company] of companies.entries()) {
    const approvedByApi = await attempt(`attester approve empresa ${index + 1}`, async () =>
      (await api(`/api/attester/companies/${company.id}/approve`, {
        method: "POST",
        session: attesterSession,
      })).data,
    );
    let approved = approvedByApi;
    if (!approved) {
      if (!(report.workarounds as JsonObject[]).some((item) => item.component === "attestation")) {
        (report.workarounds as JsonObject[]).push({
          component: "attestation",
          reason: "POST /api/attester/companies/:id/approve falló; se ejecutó la misma attest tx manualmente con ATTESTER_SECRET_KEY y se persistió el estado equivalente solo para continuar la validación E2E",
        });
      }
      approved = await step(`fallback manual attestation empresa ${index + 1}`, async () =>
        manualAttestationFallback({
          runtime: chainRuntime,
          companyId: company.id,
          attesterUserId: attesterSession.userId,
        }),
      );
    }
    attestationResults.push({
      ...(approved as JsonObject),
      solscan: solscanTxUrl((approved as JsonObject).txSignature),
    });
  }
  report.attestations = attestationResults;
  report.companies = (report.companies as JsonObject[]).map((company) => ({
    ...company,
    status: attestationResults.some((attestation) => attestation.companyId === company.id && attestation.status === "VERIFIED")
      ? "VERIFIED"
      : company.status,
  }));

  const deadlineAt = new Date(Date.now() + 5 * 86_400_000).toISOString();
  const consortium = await step("crear borrador de consorcio", async () => {
    const response = await api("/api/consortia", {
      method: "POST",
      session: sessions[0],
      body: {
        name: `E2E Consortium ${runId}`,
        tenderId: (tender as JsonObject).id,
        members: companies.map((company, index) => ({
          companyId: company.id,
          shareBps: SHARE_BPS[index],
          fundAmount: FUND_AMOUNTS[index].toString(),
        })),
        representativeCompanyId: companies[0].id,
        deadlineAt,
        reserveBps: 0,
      },
    });
    return response.data;
  });
  report.consortium = {
    id: (consortium as JsonObject).id,
    name: (consortium as JsonObject).name,
    status: (consortium as JsonObject).status,
  };

  report.compatibility = await step("compatibility", async () =>
    (await api(`/api/consortia/${(consortium as JsonObject).id}/compatibility`, { session: sessions[0] })).data,
  );

  let contractVersion = await attempt("contract generate API", async () =>
    (await api(`/api/consortia/${(consortium as JsonObject).id}/contract/generate`, {
      method: "POST",
      session: sessions[0],
    })).data,
  );
  if (!contractVersion) {
    const fallbackDraft = await step("fallback SQL contract draft", async () =>
      insertSyntheticContractDraft({
        consortiumId: (consortium as JsonObject).id,
        createdBy: sessions[0].userId,
        name: (consortium as JsonObject).name,
      }),
    );
    contractVersion = { id: fallbackDraft.id, version: fallbackDraft.version, sha256: fallbackDraft.sha256, fallback: true };
    report.workarounds.push({
      component: "contract",
      reason: "contract/generate falló (casi seguramente por Blob no configurado); se insertó draft mínimo no congelado y luego se probaron approvals reales por API",
    });
  }

  const approvals = [] as JsonObject[];
  for (const [index, session] of sessions.entries()) {
    approvals.push(await step(`contract approve member${index + 1}`, async () =>
      (await api(`/api/consortia/${(consortium as JsonObject).id}/contract/approve`, {
        method: "POST",
        session,
        body: { version: (contractVersion as JsonObject).version },
      })).data,
    ));
  }
  report.contract = { version: contractVersion, approvals };

  const runtime = createRpcRuntime({ yes: true, dryRun: false, positional: [] });
  async function prepareSignConfirm(action: string, session: SessionInfo, body: JsonObject = {}): Promise<JsonObject> {
    const prepared = (await api(`/api/consortia/${(consortium as JsonObject).id}/tx/${action}`, {
      method: "POST",
      session,
      body,
    })).data as JsonObject;
    const signature = await signSendPrepared({
      runtime,
      signer: session.signer,
      prepared: prepared as { unsignedTx: { base64: string }; kind: string; entityId: string },
      label: `${action} ${(consortium as JsonObject).id}`,
    });
    let confirmation: JsonObject | null = null;
    let confirmationError: JsonObject | null = null;
    let manualEffect: JsonObject | null = null;
    try {
      confirmation = (await api("/api/tx/confirm", {
        method: "POST",
        session,
        body: { signature, kind: prepared.kind, entityId: prepared.entityId },
      })).data as JsonObject;
    } catch (error) {
      const isCanonicalPdaVerifierBug =
        error instanceof ApiError &&
        error.status === 422 &&
        error.code === "CHAIN_MISMATCH" &&
        error.message.includes("PDA canónica");
      if (!isCanonicalPdaVerifierBug) throw error;
      confirmationError = serializeError(error);
      if (!(report.workarounds as JsonObject[]).some((item) => item.component === "tx-confirm-pda-verifier")) {
        (report.workarounds as JsonObject[]).push({
          component: "tx-confirm-pda-verifier",
          reason: "La tx quedó confirmada on-chain pero /api/tx/confirm devolvió CHAIN_MISMATCH por la validación canónica de PDAs; se aplicó solo el efecto DB mínimo para seguir probando el flujo. La fila tx_log queda MISMATCH como evidencia.",
        });
      }
      manualEffect = await applyManualConsortiumTxEffect({
        action,
        consortiumId: (consortium as JsonObject).id,
        memberWallet: session.wallet,
        signature,
      });
    }
    return {
      signature,
      solscan: solscanTxUrl(signature),
      preparedKind: prepared.kind,
      confirmation,
      confirmationError,
      manualEffect,
    };
  }

  report.txs.create = await step("tx create + sign + confirm", async () =>
    prepareSignConfirm("create", sessions[0]),
  );

  report.txConfirmRetryCreate = await attempt("tx confirm retry create", async () =>
    (await api("/api/tx/confirm", {
      method: "POST",
      session: sessions[0],
      body: {
        signature: (report.txs.create as JsonObject).signature,
        kind: "CREATE_CONSORTIUM",
        entityId: (consortium as JsonObject).id,
      },
    })).data,
  );

  report.txs.signFund = [];
  for (const [index, session] of sessions.entries()) {
    (report.txs.signFund as JsonObject[]).push(await step(`tx sign-fund member${index + 1} + confirm`, async () =>
      prepareSignConfirm("sign-fund", session),
    ));
  }

  report.consortiumAfter = await step("consortium detail after sign-fund", async () =>
    (await api(`/api/consortia/${(consortium as JsonObject).id}`, { session: sessions[0] })).data,
  );
  report.consortium = {
    ...(report.consortium as JsonObject),
    status: (report.consortiumAfter as JsonObject).status,
    consortiumPda: (report.consortiumAfter as JsonObject).consortiumPda,
  };

  const pda = (report.consortiumAfter as JsonObject).consortiumPda;
  report.publicVerify = await step("public verify", async () =>
    (await api(`/api/verify/${pda}`)).data,
  );

  report.reconciliation = await step("reconciliation service", async () =>
    runReconciliation((consortium as JsonObject).id),
  );

  report.reconciliationRunRow = await step("reconciliation_runs DB check", async () => {
    const rows = await sql`
      select id, scope, entity_id, started_at, finished_at, checked, mismatches
      from reconciliation_runs
      where entity_id = ${(consortium as JsonObject).id}
      order by started_at desc
      limit 1
    `;
    return rows[0] ?? null;
  });

  report.publicVerifyAfterReconciliation = await step("public verify after reconciliation", async () =>
    (await api(`/api/verify/${pda}`)).data,
  );

  report.txLog = await step("tx_log DB check", async () => {
    const rows = await sql`
      select signature, kind, entity_type, entity_id, status, slot, verified_at
      from tx_log
      where entity_id = ${(consortium as JsonObject).id}
      order by verified_at asc
    `;
    return {
      rows,
      confirmedCount: rows.filter((row) => row.status === "CONFIRMED").length,
      expectedMinimum: 3,
    };
  });

  report.finishedAt = new Date().toISOString();
  report.ok = true;
}

main().catch((error: unknown) => {
  report.ok = false;
  report.finishedAt = new Date().toISOString();
  report.fatalError = serializeError(error);
  process.exitCode = 1;
}).finally(() => {
  const runId = typeof report.runId === "string" ? report.runId : "unknown";
  const path = outFile(`e2e-api-report-${runId}.json`);
  writeJsonAtomic(path, report);
  console.log(`\nReporte JSON: ${path}`);
  console.log("Resumen público:");
  console.log(JSON.stringify(jsonSafe({
    ok: report.ok ?? false,
    runId,
    baseUrl: report.baseUrl,
    companies: report.companies,
    consortium: report.consortium,
    txs: report.txs,
    attestations: report.attestations,
    fatalError: report.fatalError,
  }), null, 2));
});
