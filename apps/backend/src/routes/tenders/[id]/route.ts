import { getTenderService } from "../../../container";
import { withApi } from "../../../http/withApi";
import { TenderIdParams, UpdateTenderRequest } from "@consorcios/shared/api/tenders";

export const GET = withApi(
  { auth: "user", params: TenderIdParams },
  async ({ params }) => getTenderService().get(params.id),
);

/** PATCH /api/tenders/:id: corrección manual de los requisitos extraídos. */
export const PATCH = withApi(
  { auth: "user", params: TenderIdParams, body: UpdateTenderRequest },
  async ({ params, body, session }) =>
    getTenderService().updateRequirements(params.id, body, session!),
);
