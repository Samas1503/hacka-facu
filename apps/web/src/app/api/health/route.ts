import { connection } from "next/server";
import { env } from "@/server/env";

export async function GET() {
  await connection(); // siempre dinámico, nunca prerenderizado

  const checks = {
    db: Boolean(env.DATABASE_URL),
    blob: Boolean(env.BLOB_READ_WRITE_TOKEN || process.env.VERCEL_OIDC_TOKEN),
    rpc: await fetch(env.SOLANA_RPC_URL, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "getHealth" }),
    })
      .then((r) => r.ok)
      .catch(() => false),
  };

  return Response.json({ data: { ok: Object.values(checks).every(Boolean), checks } });
}
