import { getContractService } from "@/server/container";
import { withApi } from "@/server/http/withApi";
import { ConsortiumIdParams } from "@hacka/shared/api/consortia";

/** GET /api/consortia/:id/contract — versiones + aprobaciones. */
export const GET = withApi(
  { auth: "user", params: ConsortiumIdParams },
  async ({ session, params }) =>
    getContractService().get(params.id, session!),
);
