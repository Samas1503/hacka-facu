import { getMatchingService } from "../../../../container";
import { withApi } from "../../../../http/withApi";
import { TenderMatchParams } from "@consorcios/shared/api/matching";

// POST /api/tenders/:id/matches — propone 2–3 consorcios (arquitectura.md §3.6).
export const POST = withApi(
  {
    auth: "user",
    params: TenderMatchParams,
    rateLimit: { key: "ai", limit: 10, windowSec: 3600 },
  },
  async ({ params }) => getMatchingService().propose(params.id),
);
