import type { InvokeResult } from "./llm";

const GEMINI_CHAT_COMPLETIONS_URL =
  "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions";

type GeminiErrorEntry = { error?: { message?: string; status?: string; code?: number } };
type GeminiErrorPayload = GeminiErrorEntry | GeminiErrorEntry[];

const sleep = (milliseconds: number) =>
  new Promise<void>(resolve => setTimeout(resolve, milliseconds));

function retryAfterMilliseconds(value: string | null): number | undefined {
  if (!value) return undefined;
  const seconds = Number(value);
  if (Number.isFinite(seconds)) return Math.max(0, seconds * 1000);
  const date = Date.parse(value);
  return Number.isNaN(date) ? undefined : Math.max(0, date - Date.now());
}

function safeProviderMessage(body: string, apiKey: string): string {
  if (/^\s*</.test(body)) return "HTML page returned instead of JSON";
  try {
    const parsed = JSON.parse(body) as GeminiErrorPayload;
    const entry = Array.isArray(parsed) ? parsed.find(item => item?.error) : parsed;
    return entry?.error?.message?.replaceAll(apiKey, "[REDACTED]").slice(0, 500) || "Google Gemini returned an error.";
  } catch {
    return "Google Gemini returned invalid JSON.";
  }
}

async function fetchGemini(payload: Record<string, unknown>, apiKey: string): Promise<Response> {
  const requestBody: Record<string, unknown> = { ...payload, reasoning_effort: "low" };
  delete requestBody.thinking;
  delete requestBody.reasoning;

  let lastError: unknown;
  for (let attempt = 0; attempt < 3; attempt++) {
    let response: Response;
    try {
      response = await fetch(GEMINI_CHAT_COMPLETIONS_URL, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify(requestBody),
      });
    } catch (error) {
      lastError = error;
      if (attempt === 2) break;
      await sleep(400 * 2 ** attempt);
      continue;
    }

    const retryable = response.status === 408 || response.status === 425 || response.status >= 500;
    if (!retryable || attempt === 2) return response;

    const retryAfter = retryAfterMilliseconds(response.headers.get("retry-after"));
    try {
      await response.body?.cancel();
    } catch {
      // The response body may already be settled.
    }
    await sleep(Math.min(retryAfter ?? 400 * 2 ** attempt, 5_000));
  }

  throw new Error(
    lastError instanceof Error
      ? "Google Gemini network request failed."
      : "Google Gemini request failed after transient retries."
  );
}

async function parseCompletion(response: Response): Promise<InvokeResult> {
  const body = await response.text();
  if (/^\s*</.test(body) || response.headers.get("content-type")?.includes("text/html")) {
    throw new Error(`Google Gemini returned an HTML page instead of JSON (HTTP ${response.status}).`);
  }

  let result: InvokeResult & GeminiErrorEntry;
  try {
    result = JSON.parse(body) as InvokeResult & GeminiErrorEntry;
  } catch {
    throw new Error(`Google Gemini returned invalid JSON (HTTP ${response.status}).`);
  }

  if (result.error) {
    throw new Error(`Google Gemini API error: ${result.error.message || result.error.status || "unknown error"}`);
  }
  if (!Array.isArray(result.choices)) {
    throw new Error("Google Gemini returned no completion choices.");
  }
  return result;
}

export async function invokeGoogleGemini(
  payload: Record<string, unknown>,
  apiKey: string
): Promise<InvokeResult> {
  const response = await fetchGemini(payload, apiKey);
  if (!response.ok) {
    const providerMessage = safeProviderMessage(await response.text(), apiKey);
    if (
      response.status === 401 ||
      response.status === 403 ||
      /valid api key|invalid.*api key|api key.*invalid/i.test(providerMessage)
    ) {
      throw new Error(`Google Gemini API key is invalid or not authorized (HTTP ${response.status}).`);
    }
    if (
      response.status === 429 &&
      /quota|resource.?exhausted|usage limit|exceeded/i.test(providerMessage)
    ) {
      throw new Error("Google Gemini quota unavailable (RESOURCE_EXHAUSTED, HTTP 429).");
    }
    if (response.status === 429) {
      throw new Error("Google Gemini rate limit reached (HTTP 429).");
    }
    if (response.status === 404) {
      throw new Error("Google Gemini model was not found or is unavailable (HTTP 404).");
    }
    if (response.status >= 500) {
      throw new Error(`Google Gemini temporary service error (HTTP ${response.status}).`);
    }
    throw new Error(`Google Gemini request rejected (HTTP ${response.status}): ${providerMessage}`);
  }
  return parseCompletion(response);
}
