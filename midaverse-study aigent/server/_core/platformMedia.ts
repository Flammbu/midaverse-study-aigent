import { ENV } from "./env";

const requirePlatformCredentials = () => {
  const apiUrl = ENV.forgeApiUrl.replace(/\/$/, "");
  const apiKey = ENV.forgeApiKey;
  if (!apiUrl || !apiKey) throw new Error("خدمات الذكاء الاصطناعي غير مهيأة في بيئة التشغيل.");
  return { apiUrl, apiKey };
};

async function responseError(response: Response): Promise<string> {
  const raw = await response.text().catch(() => "");
  if (/^\s*</.test(raw) || response.headers.get("content-type")?.includes("text/html")) {
    return `Platform service returned an HTML page instead of JSON (HTTP ${response.status}).`;
  }
  try {
    const data = JSON.parse(raw) as { error?: string | { message?: string }; message?: string };
    if (typeof data.error === "string") return data.error;
    if (data.error && typeof data.error === "object" && data.error.message) return data.error.message;
    if (data.message) return data.message;
  } catch {
    // Some upstream errors are plain text; callers do not expose the raw body to students.
  }
  return `Platform service returned HTTP ${response.status}`;
}

async function readServiceJson<T>(response: Response, serviceName: string): Promise<T> {
  const raw = await response.text();
  if (/^\s*</.test(raw) || response.headers.get("content-type")?.includes("text/html")) {
    throw new Error(`${serviceName} returned an HTML page instead of JSON (HTTP ${response.status}).`);
  }
  try {
    return JSON.parse(raw) as T;
  } catch {
    throw new Error(`${serviceName} returned invalid JSON (HTTP ${response.status}).`);
  }
}

export async function transcribeArabicAudio(audio: Uint8Array, mimeType: string): Promise<string> {
  const { apiUrl, apiKey } = requirePlatformCredentials();
  const form = new FormData();
  const bytes = new Uint8Array(audio);
  form.append("file", new Blob([bytes], { type: mimeType }), "midaverse-voice.webm");
  form.append("model", "whisper-1");
  form.append("response_format", "verbose_json");
  form.append("prompt", "Transcribe the student's speech. The language is Arabic; preserve Arabic wording and educational terms.");

  const response = await fetch(`${apiUrl}/v1/audio/transcriptions`, {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}` },
    body: form,
    signal: AbortSignal.timeout(90_000),
  });
  if (!response.ok) throw new Error(await responseError(response));
  const result = await readServiceJson<{ text?: unknown; error?: unknown }>(response, "Transcription service");
  if (result.error) throw new Error(typeof result.error === "string" ? result.error : "Transcription service returned an error.");
  if (typeof result.text !== "string" || !result.text.trim()) throw new Error("Transcription service returned no text.");
  return result.text.trim();
}

export type GeneratedPlatformImage = { dataUrl?: string; imageUrl?: string; mimeType: string };

export async function generatePlatformImage(prompt: string): Promise<GeneratedPlatformImage> {
  const { apiUrl, apiKey } = requirePlatformCredentials();
  const response = await fetch(`${apiUrl}/images.v1.ImageService/GenerateImage`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      "connect-protocol-version": "1",
    },
    body: JSON.stringify({ prompt }),
    signal: AbortSignal.timeout(120_000),
  });
  if (!response.ok) throw new Error(await responseError(response));
  const result = await readServiceJson<{
    image?: { url?: unknown; b64Json?: unknown; mimeType?: unknown };
    error?: unknown;
  }>(response, "Image service");
  if (result.error) throw new Error(typeof result.error === "string" ? result.error : "Image service returned an error.");
  const image = result.image;
  if (!image || typeof image !== "object") throw new Error("Image service returned no image.");
  const mimeType = typeof image.mimeType === "string" && /^image\/(png|jpeg|webp|gif)$/.test(image.mimeType)
    ? image.mimeType
    : "image/png";
  if (typeof image.b64Json === "string" && image.b64Json.length > 16_000_000) {
    throw new Error("Generated image exceeded the response size limit.");
  }
  if (typeof image.b64Json === "string" && image.b64Json.length > 0) {
    return { dataUrl: `data:${mimeType};base64,${image.b64Json}`, mimeType };
  }
  if (typeof image.url === "string") {
    try {
      const url = new URL(image.url);
      if (url.protocol !== "https:") throw new Error("Image URL must use HTTPS.");
      return { imageUrl: url.toString(), mimeType };
    } catch {
      throw new Error("Image service returned an invalid image address.");
    }
  }
  throw new Error("Image service returned neither image bytes nor a URL.");
}
