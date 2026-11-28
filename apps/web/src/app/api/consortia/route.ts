import { getConsortiumService } from "@/server/container";
import { withApi } from "@/server/http/withApi";
import {
  CreateConsortiumRequest,
  ListConsortiaQuery,
} from "@/shared/api/consortia";

export const POST = withApi(
  { auth: "user", body: CreateConsortiumRequest },
  async ({ session, body }) =>
    getConsortiumService().createDraft(session!, body),
);

export const GET = withApi(
  { auth: "user", query: ListConsortiaQuery },
  async ({ session, query }) =>
    getConsortiumService().listForUser(session!.userId, query),
);
