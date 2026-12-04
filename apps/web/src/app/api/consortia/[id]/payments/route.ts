import { getPaymentService } from "@/server/container";
import { withApi } from "@/server/http/withApi";
import { ConsortiumIdParams } from "@hacka/shared/api/consortia";

// GET /api/consortia/:id/payments — historial de cobros y reparto.
export const GET = withApi(
  { auth: "user", params: ConsortiumIdParams },
  async ({ session, params }) => getPaymentService().list(params.id, session!),
);
