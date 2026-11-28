import { connection } from "next/server";
import { list } from "@vercel/blob";
import { getDb } from "@hacka/db";
import { getServerEnv } from "@/server/env";

// runtime nodejs por defecto; `cacheComponents` no admite `export const runtime`.
type Check = "ok" | "not_configured" | "error";

async function checkDb(): Promise<Check> {
  try {
    await getDb().execute("select 1");
    return "ok";
  } catch {
    return "error";
  }
}

async function checkBlob(env: ReturnType<typeof getServerEnv>): Promise<Check> {
  if (!env.BLOB_STORE_ID && !env.BLOB_READ_WRITE_TOKEN) {
    return "not_configured";
  }
  try {
    await list({ limit: 1 });
    return "ok";
  } catch {
    return "error";
  }
}

async function checkRpc(env: ReturnType<typeof getServerEnv>): Promise<Check> {
  if (!env.SOLANA_RPC_URL) {
    return "not_configured";
  }
  try {
    const res = await fetch(env.SOLANA_RPC_URL, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "getHealth",
      }),
    });
    return res.ok ? "ok" : "error";
  } catch {
    return "error";
  }
}

export async function GET() {
  await connection(); // siempre dinámico, nunca prerenderizado
  const env = getServerEnv();

  const [db, blob, rpc] = await Promise.all([
    checkDb(),
    checkBlob(env),
    checkRpc(env),
  ]);

  return Response.json(
    { data: { db, blob, rpc } },
    { status: db === "ok" ? 200 : 503 },
  );
}
