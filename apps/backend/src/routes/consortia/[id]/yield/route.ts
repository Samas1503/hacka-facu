import { getYieldService } from "../../../../container";
import { withApi } from "../../../../http/withApi";
import { ConsortiumYieldParams } from "@consorcios/shared/api/yield";

// GET /api/consortia/:id/yield — rendimiento simulado (arquitectura.md §3.7).
export const GET = withApi(
  { auth: "user", params: ConsortiumYieldParams },
  async ({ params, session }) => getYieldService().estimate(params.id, session!),
);
