import { getConsortiumService } from "../../container";
import { withApi } from "../../http/withApi";
import {
  CreateConsortiumRequest,
  ListConsortiaQuery,
} from "@consorcios/shared/api/consortia";

export const POST = withApi(
  { auth: "user", body: CreateConsortiumRequest },
  async ({ session, body }) =>
    getConsortiumService().createDraft(session!, body),
);

export const GET = withApi(
  { auth: "user", query: ListConsortiaQuery },
  async ({ session, query }) =>
    getConsortiumService().listForActor(session!, query),
);
