import type { RateLimiter, RateLimitResult } from "@/server/ports/rate-limit";

type Window = { count: number; resetAt: number };

// Adaptador en memoria para dev y tests (ventana fija por proceso).
// TODO(#6): rateLimitsRepo(db) para compartir la ventana entre instancias.
export class MemoryRateLimiter implements RateLimiter {
  private windows = new Map<string, Window>();

  async hit(
    key: string,
    limit: number,
    windowSec: number,
  ): Promise<RateLimitResult> {
    const now = Date.now();
    let win = this.windows.get(key);
    if (!win || win.resetAt <= now) {
      win = { count: 0, resetAt: now + windowSec * 1000 };
      this.windows.set(key, win);
    }
    win.count += 1;
    const retryAfterSec = Math.max(0, Math.ceil((win.resetAt - now) / 1000));
    return { allowed: win.count <= limit, retryAfterSec };
  }
}
