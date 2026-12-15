/**
 * Google Gemini provider (default).
 *
 * Design: `mapGeminiError` and `parseModelList` are PURE functions — the
 * error classification and discovery parsing are unit-tested without mocking
 * fetch. `complete`/`listModels` are thin transport shells around them.
 *
 * The user's API key never leaves the device except in the direct request
 * to Google's endpoint. No model name is hardcoded: models come from
 * Model Discovery (`listModels`) and the user's favorite in Settings.
 */
import {
  AIProviderError,
  type AIModel, type AIProvider, type AIRequest, type AIResponse,
} from "../AIProvider";

const ENDPOINT = "https://generativelanguage.googleapis.com/v1beta";
const TIMEOUT_MS = 60_000;

/**
 * Every current Flash/Pro model "thinks" before answering, and those
 * reasoning tokens are billed against the SAME `maxOutputTokens` budget as
 * the visible answer — there is no separate allowance. The previous default
 * (8192, the bare API default) left too little room once thinking ran: the
 * model spent the whole budget reasoning about a full job posting plus the
 * redacted base, and returned finishReason MAX_TOKENS with empty text.
 *
 * 65536 is the ceiling every current Flash/Pro model accepts, so raising the
 * default costs nothing when a response is short (billing is by tokens
 * actually produced) and removes the failure mode when it isn't.
 */
const DEFAULT_MAX_OUTPUT_TOKENS = 65_536;

/* ------------------------------ pure: errors ------------------------------- */

/** Classify an HTTP failure from Gemini using status AND body message. */
export function mapGeminiError(status: number, body: unknown, model: string): AIProviderError {
  const message: string =
    (body as { error?: { message?: string } })?.error?.message ?? "";

  // Google reports retired/renamed/unknown models with 400 or 404 and an
  // explanatory message — never assume it's a quota or key problem.
  if (
    status === 404 ||
    /no longer available|not found|is not supported|does not exist|has been deprecated/i.test(message)
  ) {
    return new AIProviderError(
      `El modelo "${model}" ya no está disponible en Google (${message || "no encontrado"}). Elige otro modelo en Ajustes: la lista se actualiza automáticamente.`,
      "model-unavailable",
    );
  }
  if (status === 401 || /api key not valid|api key expired|invalid.*key/i.test(message)) {
    return new AIProviderError("La API key no es válida o expiró. Revísala en Ajustes.", "auth");
  }
  if (status === 403) {
    return new AIProviderError(
      "La API key no tiene permisos para esta operación (restricciones de la clave o del proyecto en Google).",
      "forbidden",
    );
  }
  if (status === 429) {
    return new AIProviderError(
      "Límite de uso del plan gratuito alcanzado. Espera un minuto e intenta de nuevo.",
      "rate-limit",
    );
  }
  if (status >= 500) {
    return new AIProviderError(
      `Los servidores de Gemini están fallando (HTTP ${status}). Suele resolverse en minutos.`,
      "server",
    );
  }
  return new AIProviderError(
    `Gemini rechazó la solicitud${message ? `: ${message}` : ` (HTTP ${status})`}.`,
    "bad-request",
  );
}

/** Classify transport failures (fetch threw before any HTTP status). */
export function mapTransportError(e: unknown): AIProviderError {
  const name = (e as { name?: string })?.name ?? "";
  if (name === "TimeoutError" || name === "AbortError") {
    return new AIProviderError(
      `Gemini no respondió en ${TIMEOUT_MS / 1000} segundos. Intenta de nuevo o prueba un modelo más rápido.`,
      "timeout", e,
    );
  }
  return new AIProviderError("No hay conexión con Gemini. Verifica tu red.", "network", e);
}

/* ------------------------------ pure: response ------------------------------ */

interface GenerateContentBody {
  candidates?: { content?: { parts?: { text?: string }[] }; finishReason?: string }[];
  promptFeedback?: { blockReason?: string };
}

/** Extract the response text, or throw a classified, actionable error. */
export function extractResponseText(data: GenerateContentBody): string {
  const text = data?.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("") ?? "";
  if (text) return text;

  const reason = data?.promptFeedback?.blockReason ?? data?.candidates?.[0]?.finishReason;
  // Distinct, actionable message: the generic "no content (reason:
  // MAX_TOKENS)" gives the user nothing to act on. Deliberately does NOT
  // blame the length of the input — this same path fires on the connection
  // test, where there is no job posting at all, and guessing wrong sends
  // the user to shorten something that was never the problem.
  if (reason === "MAX_TOKENS") {
    throw new AIProviderError(
      "El modelo consumió todo su presupuesto de tokens razonando, antes de llegar a escribir la respuesta. Elige un modelo que razone menos (las variantes Flash o Lite) en Ajustes; si estabas analizando una oferta muy larga, recórtala a la descripción del puesto y los requisitos.",
      "empty",
    );
  }
  throw new AIProviderError(
    reason
      ? `Gemini no devolvió contenido (motivo: ${reason}). Intenta de nuevo o cambia de modelo.`
      : "Gemini devolvió una respuesta vacía. Intenta de nuevo.",
    "empty",
  );
}

/* ------------------------ pure: model discovery ---------------------------- */

interface RawModelList {
  models?: {
    name?: string;
    displayName?: string;
    description?: string;
    supportedGenerationMethods?: string[];
  }[];
  nextPageToken?: string;
}

/** Keep only models usable for text generation; "models/x" → "x". */
export function parseModelList(raw: RawModelList): AIModel[] {
  return (raw.models ?? [])
    .filter((m) => m.supportedGenerationMethods?.includes("generateContent"))
    .map((m) => ({
      id: (m.name ?? "").replace(/^models\//, ""),
      label: m.displayName || (m.name ?? "").replace(/^models\//, ""),
      description: m.description,
    }))
    .filter((m) => m.id.length > 0)
    .sort((a, b) => a.label.localeCompare(b.label));
}

/* ------------------------------ transport shell ---------------------------- */

/**
 * Combine the request deadline with the caller's cancellation signal, so a
 * user who abandons an analysis stops the request immediately instead of
 * waiting out the full timeout.
 */
function abortSignal(caller?: AbortSignal): AbortSignal {
  const deadline = AbortSignal.timeout(TIMEOUT_MS);
  if (!caller) return deadline;
  // AbortSignal.any is widely available; fall back to the deadline alone.
  return typeof AbortSignal.any === "function"
    ? AbortSignal.any([deadline, caller])
    : deadline;
}

async function geminiFetch(path: string, init?: RequestInit, signal?: AbortSignal): Promise<Response> {
  try {
    return await fetch(`${ENDPOINT}/${path}`, { ...init, signal: abortSignal(signal) });
  } catch (e) {
    throw mapTransportError(e);
  }
}

async function safeJson(res: Response): Promise<unknown> {
  try { return await res.json(); } catch { return null; }
}

export const geminiProvider: AIProvider = {
  meta: {
    id: "gemini",
    label: "Google Gemini",
    keyHelpUrl: "https://aistudio.google.com/apikey",
    requiresKey: true,
    capabilities: { structuredOutput: true, webSearch: false, images: false },
  },

  async listModels(apiKey: string): Promise<AIModel[]> {
    if (!apiKey) throw new AIProviderError("Configura tu API key primero.", "config");
    const all: AIModel[] = [];
    let pageToken = "";
    do {
      const qs = `key=${encodeURIComponent(apiKey)}&pageSize=100${pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : ""}`;
      const res = await geminiFetch(`models?${qs}`);
      const body = await safeJson(res);
      if (!res.ok) throw mapGeminiError(res.status, body, "(descubrimiento)");
      const page = (body ?? {}) as RawModelList;
      all.push(...parseModelList(page));
      pageToken = page.nextPageToken ?? "";
    } while (pageToken && all.length < 500);
    if (all.length === 0) {
      throw new AIProviderError(
        "Google no devolvió modelos compatibles con generateContent para esta clave.",
        "model-unavailable",
      );
    }
    return all;
  },

  async complete(req: AIRequest, config): Promise<AIResponse> {
    if (!config.apiKey) throw new AIProviderError("Falta la API key de Gemini. Configúrala en Ajustes.", "config");
    if (!config.model) throw new AIProviderError("No hay un modelo seleccionado. Elige uno en Ajustes.", "config");

    const system = req.messages.filter((m) => m.role === "system").map((m) => m.content).join("\n\n");
    const user = req.messages.filter((m) => m.role === "user").map((m) => m.content).join("\n\n");

    const res = await geminiFetch(
      `models/${encodeURIComponent(config.model)}:generateContent?key=${encodeURIComponent(config.apiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(system ? { systemInstruction: { parts: [{ text: system }] } } : {}),
          contents: [{ role: "user", parts: [{ text: user }] }],
          generationConfig: {
            temperature: req.temperature ?? 0.4,
            maxOutputTokens: req.maxOutputTokens ?? DEFAULT_MAX_OUTPUT_TOKENS,
            ...(req.json ? { responseMimeType: "application/json" } : {}),
            // Constrained decoding: the model is forced to conform, rather
            // than merely asked to. `extractJson` stays as a safety net.
            ...(req.json && req.responseSchema ? { responseSchema: req.responseSchema } : {}),
          },
        }),
      },
      req.signal,
    );
    const body = await safeJson(res);
    if (!res.ok) throw mapGeminiError(res.status, body, config.model);

    return { text: extractResponseText(body as GenerateContentBody) };
  },
};
