import { getTxConfirmationService } from "@/server/container";
import { withApi } from "@/server/http/withApi";
import { ConfirmTxRequest } from "@hacka/shared/api/tx";

export const POST = withApi(
  { auth: "user", body: ConfirmTxRequest },
  async ({ session, body }) =>
    getTxConfirmationService().confirm(body, session!),
);
