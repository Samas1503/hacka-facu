import { getContractService } from "../../../../container";
import { withApi } from "../../../../http/withApi";
import { ConsortiumIdParams } from "@consorcios/shared/api/consortia";

/** GET /api/consortia/:id/contract — versiones + aprobaciones. */
export const GET = withApi(
  { auth: "user", params: ConsortiumIdParams },
  async ({ session, params }) =>
    getContractService().get(params.id, session!),
);
