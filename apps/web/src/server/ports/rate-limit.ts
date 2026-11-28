// Puerto de rate limit (seguridad.md §6): ventana fija.
// El adaptador a la tabla rate_limits de Neon llega con #6.
export interface RateLimitResult {
  allowed: boolean;
  retryAfterSec: number;
}

export interface RateLimiter {
  hit(key: string, limit: number, windowSec: number): Promise<RateLimitResult>;
}
