import { getPaymentService } from "@/server/container";
import { withApi } from "@/server/http/withApi";
import { ConsortiumIdParams } from "@/shared/api/consortia";
import { PreparePaymentRequest } from "@/shared/api/payments";

// POST /api/consortia/:id/payments/prepare — tx `distribute_payment` sin firmar.
export const POST = withApi(
  { auth: "user", params: ConsortiumIdParams, body: PreparePaymentRequest },
  async ({ session, params, body }) =>
    getPaymentService().prepare(params.id, body, session!),
);
