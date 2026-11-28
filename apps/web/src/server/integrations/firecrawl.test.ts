import { describe, expect, it, vi } from "vitest";
import { FIRECRAWL_SCRAPE_URL, ScraperError, ScraperService } from "./firecrawl";

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("ScraperService.scrape", () => {
  it("llama a Firecrawl y devuelve el markdown", async () => {
    const fetchMock = vi.fn(async () =>
      jsonResponse({ success: true, data: { markdown: "# Pliego\n\nRequisitos" } }),
    );
    const s = new ScraperService({ apiKey: "fc-key", fetch: fetchMock as typeof fetch });
    await expect(s.scrape("https://minera.example/pliego")).resolves.toEqual({
      markdown: "# Pliego\n\nRequisitos",
    });
    expect(fetchMock).toHaveBeenCalledOnce();
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(FIRECRAWL_SCRAPE_URL);
    expect(init.method).toBe("POST");
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer fc-key");
    expect(JSON.parse(init.body as string)).toMatchObject({
      url: "https://minera.example/pliego",
      formats: ["markdown"],
    });
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  it("error tipado NOT_CONFIGURED sin API key (sin llamar a la red)", async () => {
    const fetchMock = vi.fn();
    const s = new ScraperService({ apiKey: () => undefined, fetch: fetchMock as typeof fetch });
    expect(s.isConfigured()).toBe(false);
    await expect(s.scrape("https://x.example")).rejects.toMatchObject({
      name: "ScraperError",
      code: "NOT_CONFIGURED",
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each(["ftp://x.example/a", "javascript:alert(1)", "no es url", "https://u:p@x.example"])(
    "rechaza URL inválida %s",
    async (url) => {
      const fetchMock = vi.fn();
      const s = new ScraperService({ apiKey: "k", fetch: fetchMock as typeof fetch });
      await expect(s.scrape(url)).rejects.toMatchObject({ code: "INVALID_URL" });
      expect(fetchMock).not.toHaveBeenCalled();
    },
  );

  it("UPSTREAM_ERROR ante status no-2xx", async () => {
    const s = new ScraperService({
      apiKey: "k",
      fetch: (async () => jsonResponse({ error: "x" }, 502)) as typeof fetch,
    });
    await expect(s.scrape("http://x.example")).rejects.toMatchObject({ code: "UPSTREAM_ERROR" });
  });

  it("EMPTY_CONTENT si no hay markdown", async () => {
    const s = new ScraperService({
      apiKey: "k",
      fetch: (async () => jsonResponse({ success: true, data: {} })) as typeof fetch,
    });
    await expect(s.scrape("http://x.example")).rejects.toMatchObject({ code: "EMPTY_CONTENT" });
  });

  it("TIMEOUT si el fetch aborta", async () => {
    const s = new ScraperService({
      apiKey: "k",
      timeoutMs: 5,
      fetch: ((_u: string, init: RequestInit) =>
        new Promise((_, reject) => {
          init.signal?.addEventListener("abort", () => reject(init.signal?.reason));
        })) as unknown as typeof fetch,
    });
    const err = await s.scrape("http://x.example").catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ScraperError);
    expect((err as ScraperError).code).toBe("TIMEOUT");
  });
});
