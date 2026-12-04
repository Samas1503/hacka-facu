import { getConsortiumService } from "@/server/container";
import { withApi } from "@/server/http/withApi";
import {
  PrepareTxRequest,
  TxActionParams,
} from "@hacka/shared/api/consortia";
import type { TxAction } from "@/server/services/consortium.service";

export const POST = withApi(
  {
    auth: "user",
    params: TxActionParams,
    body: PrepareTxRequest,
  },
  async ({ session, params, body }) =>
    getConsortiumService().prepareTx(
      params.id,
      params.action as TxAction,
      session!,
      body ?? {},
    ),
);
