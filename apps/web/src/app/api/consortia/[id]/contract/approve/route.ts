import { getContractService } from "@/server/container";
import { withApi } from "@/server/http/withApi";
import { ConsortiumIdParams } from "@hacka/shared/api/consortia";
import { ApproveContractRequest } from "@hacka/shared/api/contracts";

/** POST /api/consortia/:id/contract/approve — body `{ version }`. */
export const POST = withApi(
  {
    auth: "user",
    params: ConsortiumIdParams,
    body: ApproveContractRequest,
  },
  async ({ session, params, body }) =>
    getContractService().approve(params.id, body.version, session!),
);
