import { getContractService } from "../../../../../container";
import { withApi } from "../../../../../http/withApi";
import { ConsortiumIdParams } from "@consorcios/shared/api/consortia";

/** POST /api/consortia/:id/contract/generate — IA + PDF + hash (rate limit ai). */
export const POST = withApi(
  {
    auth: "user",
    params: ConsortiumIdParams,
    rateLimit: { key: "ai", limit: 10, windowSec: 3600 },
  },
  async ({ session, params }) =>
    getContractService().generate(params.id, session!),
);
