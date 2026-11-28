import { getConsortiumService } from "@/server/container";
import { withApi } from "@/server/http/withApi";
import { ConsortiumIdParams } from "@/shared/api/consortia";

export const GET = withApi(
  { auth: "user", params: ConsortiumIdParams },
  async ({ session, params }) =>
    getConsortiumService().compatibility(params.id, session!),
);
