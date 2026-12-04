import { getPaymentService } from "../../../../container";
import { withApi } from "../../../../http/withApi";
import { ConsortiumIdParams } from "@consorcios/shared/api/consortia";

// GET /api/consortia/:id/payments — historial de cobros y reparto.
export const GET = withApi(
  { auth: "user", params: ConsortiumIdParams },
  async ({ session, params }) => getPaymentService().list(params.id, session!),
);
