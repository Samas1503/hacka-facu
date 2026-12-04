import { getTxConfirmationService } from "../../../container";
import { withApi } from "../../../http/withApi";
import { ConfirmTxRequest } from "@consorcios/shared/api/tx";

export const POST = withApi(
  { auth: "user", body: ConfirmTxRequest },
  async ({ session, body }) =>
    getTxConfirmationService().confirm(body, session!),
);
