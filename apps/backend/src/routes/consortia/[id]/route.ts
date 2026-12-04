import { getConsortiumService } from "../../../container";
import { withApi } from "../../../http/withApi";
import {
  ConsortiumIdParams,
  UpdateConsortiumRequest,
} from "@consorcios/shared/api/consortia";

export const GET = withApi(
  { auth: "user", params: ConsortiumIdParams },
  async ({ session, params }) =>
    getConsortiumService().get(params.id, session!),
);

export const PATCH = withApi(
  { auth: "user", params: ConsortiumIdParams, body: UpdateConsortiumRequest },
  async ({ session, params, body }) =>
    getConsortiumService().update(params.id, body, session!),
);
