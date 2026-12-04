import { getPaymentService } from "../../../../../container";
import { withApi } from "../../../../../http/withApi";
import { ConsortiumIdParams } from "@consorcios/shared/api/consortia";
import { PreparePaymentRequest } from "@consorcios/shared/api/payments";

// POST /api/consortia/:id/payments/prepare — tx `distribute_payment` sin firmar.
export const POST = withApi(
  { auth: "user", params: ConsortiumIdParams, body: PreparePaymentRequest },
  async ({ session, params, body }) =>
    getPaymentService().prepare(params.id, body, session!),
);
