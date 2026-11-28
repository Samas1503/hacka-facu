import "server-only";

import { rateLimitsRepo, type DbOrTx } from "@hacka/db/repos";

import type { RateLimiter, RateLimitResult } from "@/server/ports/rate-limit";

/** Adaptador Drizzle del puerto RateLimiter (ventana fija, hit atómico en SQL). */
export class DrizzleRateLimiter implements RateLimiter {
  private readonly repo;

  constructor(db: DbOrTx) {
    this.repo = rateLimitsRepo(db);
  }

  hit(key: string, limit: number, windowSec: number): Promise<RateLimitResult> {
    return this.repo.hit(key, limit, windowSec);
  }
}
