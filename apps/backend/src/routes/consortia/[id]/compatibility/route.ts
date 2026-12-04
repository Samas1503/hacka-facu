import { getConsortiumService } from "../../../../container";
import { withApi } from "../../../../http/withApi";
import { ConsortiumIdParams } from "@consorcios/shared/api/consortia";

export const GET = withApi(
  { auth: "user", params: ConsortiumIdParams },
  async ({ session, params }) =>
    getConsortiumService().compatibility(params.id, session!),
);
