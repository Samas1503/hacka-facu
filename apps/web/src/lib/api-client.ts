import type { z } from "zod";
import { ApiErrorSchema } from "@consorcios/shared/api/common";

export class ApiClientError extends Error {
  constructor(
    message: string,
    readonly code: string,
    readonly status: number,
    readonly details?: unknown,
  ) {
    super(message);
    this.name = "ApiClientError";
  }
}

type ApiFetchInit = Omit<RequestInit, "body"> & {
  body?: unknown;
};

/**
 * Cliente HTTP del dashboard. Todas las respuestas de la API siguen el contrato
 * `{ data } | { error }`; esta función desenvuelve `data` y valida con zod.
 */
export async function apiFetch<S extends z.ZodType>(
  path: string,
  schema: S,
  init?: ApiFetchInit,
): Promise<z.infer<S>>;
export async function apiFetch<T = unknown>(
  path: string,
  schema?: undefined,
  init?: ApiFetchInit,
): Promise<T>;
export async function apiFetch(
  path: string,
  schema?: z.ZodType,
  init: ApiFetchInit = {},
): Promise<unknown> {
  const headers = new Headers(init.headers);
  let body: BodyInit | undefined;
  if (init.body instanceof FormData || init.body instanceof Blob) {
    body = init.body;
  } else if (init.body !== undefined) {
    headers.set("content-type", "application/json");
    body = JSON.stringify(init.body);
  }

  let res: Response;
  try {
    res = await fetch(path, {
      ...init,
      body,
      headers,
      credentials: "include",
      cache: "no-store",
    });
  } catch {
    throw new ApiClientError(
      "No se pudo contactar la API. Revisá tu conexión e intentá de nuevo.",
      "NETWORK",
      0,
    );
  }

  const text = await res.text();
  let json: unknown = null;
  if (text) {
    try {
      json = JSON.parse(text);
    } catch {
      throw new ApiClientError("La API devolvió una respuesta inválida", "BAD_RESPONSE", res.status);
    }
  }

  if (!res.ok) {
    const parsedError = ApiErrorSchema.safeParse(json);
    if (parsedError.success) {
      throw new ApiClientError(
        parsedError.data.error.message,
        parsedError.data.error.code,
        res.status,
        parsedError.data.error.details,
      );
    }
    throw new ApiClientError(`Error de API (${res.status})`, "HTTP_ERROR", res.status, json);
  }

  const data = (json as { data?: unknown } | null)?.data;
  if (schema) {
    const parsed = schema.safeParse(data);
    if (!parsed.success) {
      throw new ApiClientError(
        "La API devolvió datos con un formato inesperado",
        "SCHEMA_MISMATCH",
        res.status,
        parsed.error.issues,
      );
    }
    return parsed.data;
  }
  return data;
}

export function apiErrorMessage(error: unknown): string {
  if (error instanceof ApiClientError) return error.message;
  if (error instanceof Error) return error.message;
  return "Ocurrió un error inesperado";
}
