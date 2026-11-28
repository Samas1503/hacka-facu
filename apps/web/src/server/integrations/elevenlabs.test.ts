import { describe, expect, it, vi } from "vitest";
import {
  DEMO_VOICE_SUMMARY_PATH,
  ELEVENLABS_API_BASE,
  ElevenLabsClient,
  buildVoiceSummaryText,
} from "./elevenlabs";

const CONFIG = { apiKey: "el-key", voiceId: "voice/123" };
const MP3 = new Uint8Array([0x49, 0x44, 0x33, 0x04, 0x00]);

describe("ElevenLabsClient.tts", () => {
  it("llama a la API y devuelve los bytes mp3", async () => {
    const fetchMock = vi.fn(async () => new Response(MP3, { headers: { "Content-Type": "audio/mpeg" } }));
    const client = new ElevenLabsClient({ config: CONFIG, fetch: fetchMock as typeof fetch });
    const out = await client.tts("Hola   mundo");
    expect(Array.from(out)).toEqual(Array.from(MP3));
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(
      `${ELEVENLABS_API_BASE}/text-to-speech/voice%2F123?output_format=mp3_44100_128`,
    );
    const headers = init.headers as Record<string, string>;
    expect(headers["xi-api-key"]).toBe("el-key");
    expect(headers.Accept).toBe("audio/mpeg");
    expect(JSON.parse(init.body as string)).toEqual({
      text: "Hola mundo",
      model_id: "eleven_multilingual_v2",
    });
  });

  it("NOT_CONFIGURED sin key o voice id", async () => {
    const fetchMock = vi.fn();
    const client = new ElevenLabsClient({ config: { apiKey: "k" }, fetch: fetchMock as typeof fetch });
    expect(client.isConfigured()).toBe(false);
    await expect(client.tts("hola")).rejects.toMatchObject({ code: "NOT_CONFIGURED" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("INVALID_INPUT con texto vacío", async () => {
    const client = new ElevenLabsClient({ config: CONFIG, fetch: vi.fn() as typeof fetch });
    await expect(client.tts("   ")).rejects.toMatchObject({ code: "INVALID_INPUT" });
  });

  it("UPSTREAM_ERROR ante status no-2xx", async () => {
    const client = new ElevenLabsClient({
      config: CONFIG,
      fetch: (async () => new Response("quota", { status: 401 })) as typeof fetch,
    });
    await expect(client.tts("hola")).rejects.toMatchObject({ code: "UPSTREAM_ERROR" });
  });

  it("expone la ruta del mp3 de fallback", () => {
    expect(DEMO_VOICE_SUMMARY_PATH).toBe("/demo/voice-summary.mp3");
  });
});

describe("buildVoiceSummaryText", () => {
  const data = {
    consortiumName: "Puna Logística",
    members: [
      { legalName: "Transportes Quebrada", shareBps: 4000, obligaciones: ["Aportar ocho camiones cisterna."] },
      { legalName: "Movimientos del Norte", shareBps: 6000, obligaciones: ["Operar cuatro motoniveladoras"] },
    ],
  };

  it("arma ≈40 palabras en español con las obligaciones clave", () => {
    const text = buildVoiceSummaryText(data);
    const n = text.split(/\s+/).length;
    expect(n).toBeGreaterThanOrEqual(25);
    expect(n).toBeLessThanOrEqual(55);
    expect(text).toContain("Transportes Quebrada, con 40 por ciento, debe aportar ocho camiones cisterna.");
    expect(text).toContain("Movimientos del Norte, con 60 por ciento, debe operar cuatro motoniveladoras.");
    expect(text).toMatch(/escrow/);
  });

  it("recorta con muchos socios y es determinista", () => {
    const many = {
      consortiumName: "Grande",
      members: Array.from({ length: 8 }, (_, i) => ({
        legalName: `Empresa ${i}`,
        shareBps: 1250,
        obligaciones: ["Aportar maquinaria pesada y personal calificado para la obra"],
      })),
    };
    const text = buildVoiceSummaryText(many);
    expect(text.split(/\s+/).length).toBeLessThanOrEqual(55);
    expect(text).toBe(buildVoiceSummaryText(many));
  });
});
