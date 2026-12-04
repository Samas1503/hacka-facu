import { getConsortiumService } from "../../../../../container";
import { withApi } from "../../../../../http/withApi";
import {
  PrepareTxRequest,
  TxActionParams,
} from "@consorcios/shared/api/consortia";
import type { TxAction } from "../../../../../services/consortium.service";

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
