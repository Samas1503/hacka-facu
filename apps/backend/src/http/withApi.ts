import type { z } from "zod";
import { getSession, type Session } from "../auth/session";
import { AppError } from "../errors";
import { getServerEnv } from "../env";
import { getRateLimiter } from "../container";

export type AuthMode = "public" | "user" | "attester" | "cron";

export type RateLimitKind = "auth" | "faucet" | "ai";

export type WithApiOptions<
  TBody extends z.ZodType | undefined = undefined,
  TQuery extends z.ZodType | undefined = undefined,
  TParams extends z.ZodType | undefined = undefined,
> = {
  auth: AuthMode;
  body?: TBody;
  query?: TQuery;
  params?: TParams;
  /** Ventana fija por `${kind}:${ip|wallet}` (seguridad.md §6). */
  rateLimit?: { key: RateLimitKind; limit: number; windowSec: number };
};

type InferOrUndefined<T> = T extends z.ZodType ? z.infer<T> : undefined;

export type ApiContext<
  TBody extends z.ZodType | undefined = undefined,
  TQuery extends z.ZodType | undefined = undefined,
  TParams extends z.ZodType | undefined = undefined,
> = {
  req: Request;
  requestId: string;
  session: Session | null;
  body: InferOrUndefined<TBody>;
  query: InferOrUndefined<TQuery>;
  params: InferOrUndefined<TParams>;
};

type RouteContext = {
  params?: Promise<Record<string, string | string[]>>;
};

// Un handler puede devolver un Response creado por otra implementación (p. ej. la de
// @hono/node-server), así que no alcanza con `instanceof`.
function isResponse(value: unknown): value is Response {
  if (value instanceof Response) return true;
  const v = value as Partial<Response> | null;
  return (
    typeof v === "object" &&
    v !== null &&
    typeof v.status === "number" &&
    typeof v.arrayBuffer === "function"
  );
}

function newRequestId(): string {
  return crypto.randomUUID();
}

function errorBody(
  code: string,
  message: string,
  details?: unknown,
): { error: { code: string; message: string; details?: unknown } } {
  const error: { code: string; message: string; details?: unknown } = {
    code,
    message,
  };
  if (details !== undefined) {
    error.details = details;
  }
  return { error };
}

function jsonResponse(
  body: unknown,
  status: number,
  requestId: string,
): Response {
  return Response.json(body, {
    status,
    headers: { "x-request-id": requestId },
  });
}

function checkOrigin(req: Request): void {
  if (req.method === "GET" || req.method === "HEAD" || req.method === "OPTIONS") {
    return;
  }

  const appUrl = process.env.NEXT_PUBLIC_APP_URL;
  if (!appUrl) {
    // Sin env: permitir en desarrollo.
    if (process.env.NODE_ENV !== "production") {
      return;
    }
    throw new AppError(
      "FORBIDDEN",
      "Origin check failed: NEXT_PUBLIC_APP_URL no configurada",
    );
  }

  const origin = req.headers.get("origin");
  if (!origin) {
    // Requests same-origin desde navegadores modernos envían Origin en
    // mutaciones; sin Origin (curl/scripts) se permite.
    return;
  }

  let expected: string;
  try {
    expected = new URL(appUrl).origin;
  } catch {
    throw new AppError("FORBIDDEN", "NEXT_PUBLIC_APP_URL inválida");
  }

  if (origin !== expected) {
    throw new AppError("FORBIDDEN", "Origin no permitido", 403, { origin });
  }
}

function checkCronAuth(req: Request): void {
  const env = getServerEnv();
  const secret = env.CRON_SECRET;
  const header = req.headers.get("authorization");
  if (!secret || header !== `Bearer ${secret}`) {
    throw new AppError("UNAUTHORIZED", "Cron no autorizado");
  }
}

async function parseBody<T extends z.ZodType>(
  req: Request,
  schema: T,
): Promise<z.infer<T>> {
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    throw new AppError("VALIDATION", "JSON inválido", 400, {
      issues: [{ message: "Body must be valid JSON" }],
    });
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    throw new AppError("VALIDATION", "Validación fallida", 400, {
      issues: parsed.error.issues,
    });
  }
  return parsed.data;
}

function parseQuery<T extends z.ZodType>(
  req: Request,
  schema: T,
): z.infer<T> {
  const url = new URL(req.url);
  const obj: Record<string, string> = {};
  url.searchParams.forEach((value, key) => {
    obj[key] = value;
  });
  const parsed = schema.safeParse(obj);
  if (!parsed.success) {
    throw new AppError("VALIDATION", "Validación fallida", 400, {
      issues: parsed.error.issues,
    });
  }
  return parsed.data;
}

function parseParams<T extends z.ZodType>(
  raw: Record<string, string | string[]>,
  schema: T,
): z.infer<T> {
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    throw new AppError("VALIDATION", "Validación fallida", 400, {
      issues: parsed.error.issues,
    });
  }
  return parsed.data;
}

/**
 * Wrapper de route handlers: auth, RBAC, zod, errores estándar, requestId.
 * docs/architecture/backend/arquitectura.md §1 · seguridad.md §3, §6.
 */
export function withApi<
  TBody extends z.ZodType | undefined = undefined,
  TQuery extends z.ZodType | undefined = undefined,
  TParams extends z.ZodType | undefined = undefined,
  TData = unknown,
>(
  options: WithApiOptions<TBody, TQuery, TParams>,
  handler: (
    ctx: ApiContext<TBody, TQuery, TParams>,
  ) => Promise<TData | Response>,
): (req: Request, routeCtx?: RouteContext) => Promise<Response> {
  return async (req: Request, routeCtx?: RouteContext): Promise<Response> => {
    const requestId = req.headers.get("x-request-id")?.trim() || newRequestId();

    try {
      checkOrigin(req);

      let session: Session | null = null;

      if (options.auth === "cron") {
        checkCronAuth(req);
      } else if (options.auth === "user" || options.auth === "attester") {
        session = await getSession(req);
        if (!session) {
          throw new AppError("UNAUTHORIZED", "No autenticado");
        }
        if (options.auth === "attester" && session.role !== "attester") {
          throw new AppError("FORBIDDEN", "Se requiere rol attester");
        }
      } else {
        // public: sesión opcional
        session = await getSession(req);
      }

      if (options.rateLimit) {
        const { key, limit, windowSec } = options.rateLimit;
        const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
        // Faucet: por wallet de la sesión (cambiar de IP no da más fondos);
        // IP solo si no hay sesión. Resto: IP y, si falta, wallet.
        const subject =
          key === "faucet"
            ? (session?.wallet ?? ip ?? "anon")
            : (ip ?? session?.wallet ?? "anon");
        const { allowed, retryAfterSec } = await getRateLimiter().hit(
          `${key}:${subject}`,
          limit,
          windowSec,
        );
        if (!allowed) {
          throw new AppError(
            "RATE_LIMITED",
            "Demasiadas solicitudes",
            429,
            { retryAfterSec },
          );
        }
      }

      const body = options.body
        ? await parseBody(req, options.body)
        : undefined;
      const query = options.query ? parseQuery(req, options.query) : undefined;
      const rawParams = routeCtx?.params ? await routeCtx.params : {};
      const params = options.params
        ? parseParams(rawParams, options.params)
        : undefined;

      const ctx = {
        req,
        requestId,
        session,
        body,
        query,
        params,
      } as ApiContext<TBody, TQuery, TParams>;

      const result = await handler(ctx);

      if (isResponse(result)) {
        const headers = new Headers(result.headers);
        if (!headers.has("x-request-id")) {
          headers.set("x-request-id", requestId);
        }
        return new Response(result.body, {
          status: result.status,
          statusText: result.statusText,
          headers,
        });
      }

      return jsonResponse({ data: result }, 200, requestId);
    } catch (err) {
      if (err instanceof AppError) {
        const res = jsonResponse(
          errorBody(err.code, err.message, err.details),
          err.httpStatus,
          requestId,
        );
        const retryAfter =
          err.code === "RATE_LIMITED" &&
          typeof (err.details as { retryAfterSec?: unknown } | undefined)
            ?.retryAfterSec === "number"
            ? (err.details as { retryAfterSec: number }).retryAfterSec
            : undefined;
        if (retryAfter !== undefined) {
          res.headers.set("retry-after", String(retryAfter));
        }
        return res;
      }

      console.error(`[${requestId}] Unhandled error`, err);
      return jsonResponse(
        errorBody("INTERNAL", "Error interno"),
        500,
        requestId,
      );
    }
  };
}
