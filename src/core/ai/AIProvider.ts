/**
 * AIProvider — the port that decouples CVFlow from any AI vendor.
 *
 * Business logic (tailor pipeline, prompt engine) only ever sees this
 * interface. Adding OpenAI, Claude, OpenRouter or Ollama means writing one
 * new file that implements it and registering it in `providers/index.ts`.
 *
 * There are NO hardcoded model names anywhere in the app: providers expose
 * `listModels()` (Model Discovery) and the user picks a favorite in Settings.
 */

import type { ResponseSchema } from "./responseSchemas";

export interface AIMessage {
  role: "system" | "user";
  content: string;
}

export interface AIRequest {
  messages: AIMessage[];
  /** Ask the provider for a strict-JSON response when it supports it. */
  json?: boolean;
  /**
   * Schema for constrained decoding. Providers that advertise
   * `structuredOutput` force the model to conform to it; the rest ignore it
   * and fall back to prompt instructions + `extractJson`.
   */
  responseSchema?: ResponseSchema;
  temperature?: number;
  maxOutputTokens?: number;
  /**
   * How much brain the step needs. Providers with a single model ignore it;
   * Claude maps "fast" to its light model and "deep" to its strong one.
   */
  effort?: "fast" | "deep";
  /**
   * How long to think with that model. Providers that cannot be told ignore it;
   * absent leaves the model's own default.
   */
  thinking?: "low" | "medium" | "high";
  /** What this call is for, in the person's words: shown in the usage list. */
  task?: string;
  /** Let the provider search the web. Only providers that can do it honour it. */
  web?: boolean;
  /** Pictures for the model to read; only providers that declare `images` take them. */
  images?: Blob[];
  /** Lets the UI cancel an in-flight request the user no longer wants. */
  signal?: AbortSignal;
}

export interface AIResponse {
  text: string;
  /** Pages the answer drew on, when the provider searched the web. */
  sources?: { url: string; title: string }[];
}

/** A model as discovered from the provider's own API. Never hardcoded. */
export interface AIModel {
  id: string;
  label: string;
  description?: string;
}

export interface AIProviderMeta {
  id: string;
  label: string;
  /** How the user obtains credentials, shown in Settings. */
  keyHelpUrl: string;
  requiresKey: boolean;
  /**
   * Declared capabilities. The pipeline adapts its strategy from these
   * instead of branching on provider ids, so provider-specific knowledge
   * never leaks outside the adapter that owns it.
   */
  capabilities: {
    /** Supports constrained decoding against a response schema. */
    structuredOutput: boolean;
    /** Can search the web for a request that asks for it. */
    webSearch: boolean;
    /** Can read pictures sent with a request (a screenshot of a posting). */
    images: boolean;
  };
}

export interface AIProviderConfig {
  apiKey: string;
  model: string;
}

export interface AIProvider {
  meta: AIProviderMeta;
  /** Model Discovery: query the vendor for models usable with this key. */
  listModels(apiKey: string): Promise<AIModel[]>;
  complete(req: AIRequest, config: AIProviderConfig): Promise<AIResponse>;
}

/* ------------------------------ error taxonomy ----------------------------- */

/**
 * Every provider failure is classified. The UI maps codes to actions
 * ("model-unavailable" → clear favorite and send the user to Settings),
 * and messages are written for humans — never misleading.
 */
export type AIErrorCode =
  | "config"             // missing API key or no model selected
  | "auth"               // invalid/expired API key (400 key / 401)
  | "forbidden"          // key valid but lacks permission (403)
  | "model-unavailable"  // model retired, renamed or nonexistent (404 / body message)
  | "rate-limit"         // 429
  | "bad-request"        // request rejected for another reason (400)
  | "server"             // 5xx at the provider
  | "timeout"            // no response within the deadline
  | "network"            // fetch failed (offline, DNS, CORS)
  | "empty"              // 200 but no usable text (safety block, truncation)
  | "format";            // response text was not valid JSON per the schema

export class AIProviderError extends Error {
  constructor(
    message: string,
    public readonly code: AIErrorCode,
    public readonly cause?: unknown,
  ) {
    super(message);
    this.name = "AIProviderError";
  }
}

/** Strip markdown fences and parse the first JSON object/array in a response. */
export function extractJson<T>(text: string): T {
  const cleaned = text.replace(/```json/gi, "").replace(/```/g, "").trim();
  const start = Math.min(
    ...["{", "["].map((c) => {
      const i = cleaned.indexOf(c);
      return i === -1 ? Number.POSITIVE_INFINITY : i;
    }),
  );
  if (!Number.isFinite(start)) {
    throw new Error("La respuesta no contiene JSON.");
  }
  const candidate = cleaned.slice(start);
  const end = Math.max(candidate.lastIndexOf("}"), candidate.lastIndexOf("]"));
  return JSON.parse(candidate.slice(0, end + 1)) as T;
}
