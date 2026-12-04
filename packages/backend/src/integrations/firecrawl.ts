import "server-only";
import { getServerEnv } from "../env";

export const FIRECRAWL_SCRAPE_URL = "https://api.firecrawl.dev/v2/scrape";
export const FIRECRAWL_TIMEOUT_MS = 20_000;
const MAX_MARKDOWN_CHARS = 500_000;

export type ScraperErrorCode =
  | "NOT_CONFIGURED"
  | "INVALID_URL"
  | "TIMEOUT"
  | "UPSTREAM_ERROR"
  | "EMPTY_CONTENT";

/** Error tipado: ante cualquiera, el caller ofrece subir el PDF del pliego. */
export class ScraperError extends Error {
  constructor(
    readonly code: ScraperErrorCode,
    message: string,
    options?: { cause?: unknown },
  ) {
    super(message, options);
    this.name = "ScraperError";
  }
}

export type ScraperDeps = {
  apiKey?: string | (() => string | undefined);
  fetch?: typeof fetch;
  timeoutMs?: number;
};

function apiKeyFromEnv(): string | undefined {
  try {
    return getServerEnv().FIRECRAWL_API_KEY;
  } catch {
    return undefined;
  }
}

export function assertHttpUrl(raw: string): URL {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new ScraperError("INVALID_URL", "URL inválida");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new ScraperError("INVALID_URL", "La URL debe ser http o https");
  }
  if (url.username || url.password) {
    throw new ScraperError("INVALID_URL", "La URL no puede incluir credenciales");
  }
  return url;
}

export class ScraperService {
  private readonly getKey: () => string | undefined;
  private readonly fetchImpl: typeof fetch;
  private readonly timeoutMs: number;

  constructor(deps: ScraperDeps = {}) {
    const key = deps.apiKey;
    this.getKey = typeof key === "function" ? key : key !== undefined ? () => key : apiKeyFromEnv;
    this.fetchImpl = deps.fetch ?? fetch;
    this.timeoutMs = deps.timeoutMs ?? FIRECRAWL_TIMEOUT_MS;
  }

  isConfigured(): boolean {
    return Boolean(this.getKey());
  }

  async scrape(rawUrl: string): Promise<{ markdown: string }> {
    const url = assertHttpUrl(rawUrl);
    const apiKey = this.getKey();
    if (!apiKey) {
      throw new ScraperError("NOT_CONFIGURED", "Firecrawl no está configurado (FIRECRAWL_API_KEY)");
    }

    let res: Response;
    try {
      res = await this.fetchImpl(FIRECRAWL_SCRAPE_URL, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          url: url.toString(),
          formats: ["markdown"],
          onlyMainContent: true,
          timeout: this.timeoutMs,
        }),
        signal: AbortSignal.timeout(this.timeoutMs),
      });
    } catch (err) {
      const isTimeout =
        err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError");
      throw new ScraperError(
        isTimeout ? "TIMEOUT" : "UPSTREAM_ERROR",
        isTimeout ? "Firecrawl no respondió a tiempo" : "No se pudo contactar a Firecrawl",
        { cause: err },
      );
    }

    if (!res.ok) {
      throw new ScraperError("UPSTREAM_ERROR", `Firecrawl respondió ${res.status}`);
    }

    let body: unknown;
    try {
      body = await res.json();
    } catch (err) {
      throw new ScraperError("UPSTREAM_ERROR", "Respuesta de Firecrawl inválida", { cause: err });
    }

    const data = (body as { success?: boolean; data?: { markdown?: unknown } } | null) ?? {};
    const markdown = typeof data.data?.markdown === "string" ? data.data.markdown.trim() : "";
    if (data.success === false || !markdown) {
      throw new ScraperError("EMPTY_CONTENT", "Firecrawl no devolvió contenido");
    }
    return { markdown: markdown.slice(0, MAX_MARKDOWN_CHARS) };
  }
}
