import "server-only";
import { getServerEnv } from "../env";

export const ELEVENLABS_API_BASE = "https://api.elevenlabs.io/v1";
export const ELEVENLABS_MODEL_ID = "eleven_multilingual_v2";
export const ELEVENLABS_OUTPUT_FORMAT = "mp3_44100_128";
export const ELEVENLABS_TIMEOUT_MS = 30_000;
const MAX_TTS_CHARS = 1_000;

/**
 * Fallback: si ElevenLabs no está configurado o falla, el caller (VoiceService)
 * sirve este mp3 pre-generado (ver docs/specs/backend/arquitectura.md §5).
 */
export const DEMO_VOICE_SUMMARY_PATH = "/demo/voice-summary.mp3";

export type ElevenLabsErrorCode = "NOT_CONFIGURED" | "INVALID_INPUT" | "TIMEOUT" | "UPSTREAM_ERROR";

export class ElevenLabsError extends Error {
  constructor(
    readonly code: ElevenLabsErrorCode,
    message: string,
    options?: { cause?: unknown },
  ) {
    super(message, options);
    this.name = "ElevenLabsError";
  }
}

export type ElevenLabsConfig = { apiKey?: string; voiceId?: string };

function configFromEnv(): ElevenLabsConfig {
  try {
    const env = getServerEnv();
    return { apiKey: env.ELEVENLABS_API_KEY, voiceId: env.ELEVENLABS_VOICE_ID };
  } catch {
    return {};
  }
}

export class ElevenLabsClient {
  private readonly getConfig: () => ElevenLabsConfig;
  private readonly fetchImpl: typeof fetch;
  private readonly timeoutMs: number;

  constructor(
    deps: {
      config?: ElevenLabsConfig | (() => ElevenLabsConfig);
      fetch?: typeof fetch;
      timeoutMs?: number;
    } = {},
  ) {
    const c = deps.config;
    this.getConfig = typeof c === "function" ? c : c ? () => c : configFromEnv;
    this.fetchImpl = deps.fetch ?? fetch;
    this.timeoutMs = deps.timeoutMs ?? ELEVENLABS_TIMEOUT_MS;
  }

  isConfigured(): boolean {
    const { apiKey, voiceId } = this.getConfig();
    return Boolean(apiKey && voiceId);
  }

  /** Text-to-speech → bytes mp3. */
  async tts(text: string): Promise<Uint8Array> {
    const clean = text.replace(/\s+/g, " ").trim();
    if (!clean || clean.length > MAX_TTS_CHARS) {
      throw new ElevenLabsError("INVALID_INPUT", `El texto debe tener entre 1 y ${MAX_TTS_CHARS} caracteres`);
    }
    const { apiKey, voiceId } = this.getConfig();
    if (!apiKey || !voiceId) {
      throw new ElevenLabsError(
        "NOT_CONFIGURED",
        "ElevenLabs no está configurado (ELEVENLABS_API_KEY / ELEVENLABS_VOICE_ID)",
      );
    }

    const url =
      `${ELEVENLABS_API_BASE}/text-to-speech/${encodeURIComponent(voiceId)}` +
      `?output_format=${ELEVENLABS_OUTPUT_FORMAT}`;
    let res: Response;
    try {
      res = await this.fetchImpl(url, {
        method: "POST",
        headers: {
          "xi-api-key": apiKey,
          "Content-Type": "application/json",
          Accept: "audio/mpeg",
        },
        body: JSON.stringify({ text: clean, model_id: ELEVENLABS_MODEL_ID }),
        signal: AbortSignal.timeout(this.timeoutMs),
      });
    } catch (err) {
      const isTimeout =
        err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError");
      throw new ElevenLabsError(
        isTimeout ? "TIMEOUT" : "UPSTREAM_ERROR",
        isTimeout ? "ElevenLabs no respondió a tiempo" : "No se pudo contactar a ElevenLabs",
        { cause: err },
      );
    }
    if (!res.ok) {
      throw new ElevenLabsError("UPSTREAM_ERROR", `ElevenLabs respondió ${res.status}`);
    }
    const bytes = new Uint8Array(await res.arrayBuffer());
    if (bytes.byteLength === 0) {
      throw new ElevenLabsError("UPSTREAM_ERROR", "ElevenLabs devolvió audio vacío");
    }
    return bytes;
  }
}

export type VoiceSummaryData = {
  consortiumName: string;
  members: { legalName: string; shareBps: number; obligaciones: string[] }[];
};

const TARGET_WORDS = 40;
const MAX_WORDS = 55;

function words(text: string): string[] {
  return text.replace(/\s+/g, " ").trim().split(" ").filter(Boolean);
}

function pct(bps: number): string {
  const v = bps / 100;
  return Number.isInteger(v) ? `${v}` : v.toFixed(1).replace(".", ",");
}

/**
 * Texto de ≈40 palabras en español con la obligación principal de cada socio.
 * Determinista (se cachea por contractHash).
 */
export function buildVoiceSummaryText(data: VoiceSummaryData): string {
  const intro = `Resumen de la UTE ${data.consortiumName.trim()}.`;
  const parts = data.members.map((m) => {
    const main = (m.obligaciones[0] ?? "cumplir el pliego").replace(/[.;\s]+$/, "");
    const first = main.charAt(0).toLowerCase() + main.slice(1);
    return `${m.legalName.trim()}, con ${pct(m.shareBps)} por ciento, debe ${first}.`;
  });
  const outro = "Los cobros se reparten automáticamente desde el escrow según esas participaciones.";

  let text = [intro, ...parts].join(" ");
  if (words(`${text} ${outro}`).length <= MAX_WORDS) text = `${text} ${outro}`;
  else if (words(text).length > MAX_WORDS) {
    text = `${words(text).slice(0, TARGET_WORDS).join(" ").replace(/[,;:]$/, "")}.`;
  }
  return text;
}
