import { Hono, type Context } from "hono";

import * as attesterCompaniesIdApprove from "./routes/attester/companies/[id]/approve/route";
import * as attesterCompaniesIdReject from "./routes/attester/companies/[id]/reject/route";
import * as attesterCompaniesIdRevoke from "./routes/attester/companies/[id]/revoke/route";
import * as attesterQueue from "./routes/attester/queue/route";
import * as authLogout from "./routes/auth/logout/route";
import * as authNonce from "./routes/auth/nonce/route";
import * as authVerify from "./routes/auth/verify/route";
import * as companiesIdDocuments from "./routes/companies/[id]/documents/route";
import * as companiesId from "./routes/companies/[id]/route";
import * as companies from "./routes/companies/route";
import * as consortiaIdCompatibility from "./routes/consortia/[id]/compatibility/route";
import * as consortiaIdContractVersionPdf from "./routes/consortia/[id]/contract/[version]/pdf/route";
import * as consortiaIdContractApprove from "./routes/consortia/[id]/contract/approve/route";
import * as consortiaIdContractGenerate from "./routes/consortia/[id]/contract/generate/route";
import * as consortiaIdContract from "./routes/consortia/[id]/contract/route";
import * as consortiaIdPaymentsPrepare from "./routes/consortia/[id]/payments/prepare/route";
import * as consortiaIdPayments from "./routes/consortia/[id]/payments/route";
import * as consortiaId from "./routes/consortia/[id]/route";
import * as consortiaIdTxAction from "./routes/consortia/[id]/tx/[action]/route";
import * as consortiaIdVoiceSummary from "./routes/consortia/[id]/voice-summary/route";
import * as consortiaIdYield from "./routes/consortia/[id]/yield/route";
import * as consortia from "./routes/consortia/route";
import * as devnetFaucet from "./routes/devnet/faucet/route";
import * as documentsIdDownload from "./routes/documents/[id]/download/route";
import * as health from "./routes/health/route";
import * as me from "./routes/me/route";
import * as tendersIdMatches from "./routes/tenders/[id]/matches/route";
import * as tendersId from "./routes/tenders/[id]/route";
import * as tenders from "./routes/tenders/route";
import * as txConfirm from "./routes/tx/confirm/route";
import * as verifyPda from "./routes/verify/[pda]/route";

// Los handlers mantienen la firma (req, { params }) de los route handlers de Next,
// así sus tests los siguen llamando directo.
function ctx(c: Context) {
  return { params: Promise.resolve(c.req.param() as Record<string, string>) };
}

export const app = new Hono();

app.post("/api/attester/companies/:id/approve", (c) => attesterCompaniesIdApprove.POST(c.req.raw, ctx(c)));
app.post("/api/attester/companies/:id/reject", (c) => attesterCompaniesIdReject.POST(c.req.raw, ctx(c)));
app.post("/api/attester/companies/:id/revoke", (c) => attesterCompaniesIdRevoke.POST(c.req.raw, ctx(c)));
app.get("/api/attester/queue", (c) => attesterQueue.GET(c.req.raw, ctx(c)));
app.post("/api/auth/logout", (c) => authLogout.POST(c.req.raw, ctx(c)));
app.get("/api/auth/nonce", (c) => authNonce.GET(c.req.raw, ctx(c)));
app.post("/api/auth/verify", (c) => authVerify.POST(c.req.raw, ctx(c)));
app.post("/api/companies/:id/documents", (c) => companiesIdDocuments.POST(c.req.raw, ctx(c)));
app.get("/api/companies/:id/documents", (c) => companiesIdDocuments.GET(c.req.raw, ctx(c)));
app.get("/api/companies/:id", (c) => companiesId.GET(c.req.raw, ctx(c)));
app.patch("/api/companies/:id", (c) => companiesId.PATCH(c.req.raw, ctx(c)));
app.post("/api/companies", (c) => companies.POST(c.req.raw, ctx(c)));
app.get("/api/companies", (c) => companies.GET(c.req.raw, ctx(c)));
app.get("/api/consortia/:id/compatibility", (c) => consortiaIdCompatibility.GET(c.req.raw, ctx(c)));
app.get("/api/consortia/:id/contract/:version/pdf", (c) => consortiaIdContractVersionPdf.GET(c.req.raw, ctx(c)));
app.post("/api/consortia/:id/contract/approve", (c) => consortiaIdContractApprove.POST(c.req.raw, ctx(c)));
app.post("/api/consortia/:id/contract/generate", (c) => consortiaIdContractGenerate.POST(c.req.raw, ctx(c)));
app.get("/api/consortia/:id/contract", (c) => consortiaIdContract.GET(c.req.raw, ctx(c)));
app.post("/api/consortia/:id/payments/prepare", (c) => consortiaIdPaymentsPrepare.POST(c.req.raw, ctx(c)));
app.get("/api/consortia/:id/payments", (c) => consortiaIdPayments.GET(c.req.raw, ctx(c)));
app.get("/api/consortia/:id", (c) => consortiaId.GET(c.req.raw, ctx(c)));
app.patch("/api/consortia/:id", (c) => consortiaId.PATCH(c.req.raw, ctx(c)));
app.post("/api/consortia/:id/tx/:action", (c) => consortiaIdTxAction.POST(c.req.raw, ctx(c)));
app.post("/api/consortia/:id/voice-summary", (c) => consortiaIdVoiceSummary.POST(c.req.raw, ctx(c)));
app.get("/api/consortia/:id/voice-summary", (c) => consortiaIdVoiceSummary.GET(c.req.raw, ctx(c)));
app.get("/api/consortia/:id/yield", (c) => consortiaIdYield.GET(c.req.raw, ctx(c)));
app.post("/api/consortia", (c) => consortia.POST(c.req.raw, ctx(c)));
app.get("/api/consortia", (c) => consortia.GET(c.req.raw, ctx(c)));
app.post("/api/devnet/faucet", (c) => devnetFaucet.POST(c.req.raw, ctx(c)));
app.get("/api/documents/:id/download", (c) => documentsIdDownload.GET(c.req.raw, ctx(c)));
app.get("/api/health", (c) => health.GET(c.req.raw, ctx(c)));
app.get("/api/me", (c) => me.GET(c.req.raw, ctx(c)));
app.post("/api/tenders/:id/matches", (c) => tendersIdMatches.POST(c.req.raw, ctx(c)));
app.get("/api/tenders/:id", (c) => tendersId.GET(c.req.raw, ctx(c)));
app.patch("/api/tenders/:id", (c) => tendersId.PATCH(c.req.raw, ctx(c)));
app.post("/api/tenders", (c) => tenders.POST(c.req.raw, ctx(c)));
app.get("/api/tenders", (c) => tenders.GET(c.req.raw, ctx(c)));
app.post("/api/tx/confirm", (c) => txConfirm.POST(c.req.raw, ctx(c)));
app.get("/api/verify/:pda", (c) => verifyPda.GET(c.req.raw, ctx(c)));

app.notFound((c) =>
  c.json({ error: { code: "NOT_FOUND", message: "Ruta no encontrada" } }, 404),
);
