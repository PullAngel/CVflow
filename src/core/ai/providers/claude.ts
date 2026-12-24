/**
 * Claude as the AI engine, with no API key: the page asks Claude through the
 * host that serves it, and the viewer's own account pays and consents.
 *
 * Two hosts exist and this adapter speaks to whichever is there, so the same
 * build runs in both:
 *   • `claude.use("sample")` — models by name or tier, optional web search.
 *   • `claude.complete(prompt)` — the older, text-in text-out call.
 *
 * Everything vendor-specific stays here. The runtime is injected so tests can
 * stand in for Claude; nothing in core touches `window`.
 */
import {
  AIProviderError,
  type AIMessage, type AIProvider, type AIRequest, type AIResponse,
} from "../AIProvider";
import { CLAUDE_MODELS, type Effort } from "./claudeModels";

export interface ClaudeRuntime {
  kind: "sample" | "complete";
  canSearch: boolean;
  canImages: boolean;
  run(input: string, opts: { effort: Effort; thinking?: "low" | "medium" | "high"; web: boolean; images?: Blob[]; signal?: AbortSignal }): Promise<{
    text: string; sources: { url: string; title: string }[];
    /** The model that answered, when the host says it. */
    model?: string;
  }>;
}

/** The reply to `sample()` when it works. */
interface SampleResult { modelApplied?: string; modelTierApplied?: string; text?: string; sources?: { url?: string; title?: string }[] }
type SampleFn = ((input: string, opts?: Record<string, unknown>) => Promise<SampleResult>)
  & { limits?: () => Promise<{ webSearch?: boolean; images?: boolean }> };

async function fromSample(g: { use?: (name: string) => Promise<unknown> }): Promise<ClaudeRuntime | null> {
  const sample = (await g.use?.("sample").catch(() => null)) as SampleFn | null | undefined;
  if (typeof sample !== "function") return null;
  const limits = (await sample.limits?.().catch(() => ({}))) as { webSearch?: boolean; images?: boolean } | undefined;
  const canSearch = Boolean(limits?.webSearch);
  return {
    kind: "sample",
    canSearch,
    canImages: Boolean(limits?.images),
    async run(input, { effort, thinking, web, images, signal }) {
      const model = CLAUDE_MODELS[effort];
      const res = await sample(input, {
        model: model.id,
        modelTier: model.tier,
        ...(thinking ? { effort: thinking } : {}),
        signal,
        ...(web ? { webSearch: true } : {}),
        ...(images?.length ? { images } : {}),
      });
      const sources = (res.sources ?? [])
        .filter((s): s is { url: string; title?: string } => typeof s.url === "string")
        .map((s) => ({ url: s.url, title: s.title ?? "" }));
      return { text: res.text ?? "", sources, model: res.modelApplied ?? (res.modelTierApplied ? `equivalente (${res.modelTierApplied})` : undefined) };
    },
  };
}

function fromComplete(g: { complete?: (prompt: string) => Promise<unknown> }): ClaudeRuntime | null {
  if (typeof g.complete !== "function") return null;
  const complete = g.complete.bind(g);
  return {
    kind: "complete",
    canSearch: false,
    canImages: false,
    // This host picks its own model and has no search: effort is advisory.
    async run(input) {
      const out = await complete(input);
      return { text: typeof out === "string" ? out : String((out as { text?: string })?.text ?? ""), sources: [] };
    },
  };
}

/** The runtime this page was served into, or null outside Claude. */
export async function detectRuntime(g: unknown): Promise<ClaudeRuntime | null> {
  if (!g || typeof g !== "object") return null;
  return (await fromSample(g as never)) ?? fromComplete(g as never);
}

/**
 * Neither host takes a system role, and the pipeline's corrective retry adds a
 * second user message, so everything becomes one block: rules first.
 */
export function toInput(messages: AIMessage[]): string {
  return messages.map((m) => m.content).join("\n\n");
}

function mapError(e: unknown): AIProviderError {
  const code = (e as { code?: string })?.code;
  if (code === "not_granted") {
    return new AIProviderError("Necesito tu permiso para usar Claude en esta página. Vuelve a intentarlo y acéptalo.", "config", e);
  }
  if (code === "rate_limited") {
    return new AIProviderError("Llegaste al límite de uso de Claude por ahora. Espera unos minutos.", "rate-limit", e);
  }
  if ((e as { name?: string })?.name === "AbortError") {
    return new AIProviderError("La consulta a Claude se canceló.", "timeout", e);
  }
  return new AIProviderError("Claude no pudo responder. Intenta de nuevo.", "server", e);
}

/** What this session has asked of Claude. The page cannot see the plan's remaining balance, only its own calls. */
export interface CallRecord { task: string; asked: Effort; model: string; thinking: string; seconds: number; sent: number; received: number }
export const usage = { fast: 0, deep: 0, web: 0 };
/** The last calls, one by one: which model answered, how long it took and how much text went each way. */
export const callLog: CallRecord[] = [];
export const resetUsage = () => { usage.fast = 0; usage.deep = 0; usage.web = 0; callLog.length = 0; };

export function createClaudeProvider(load: () => Promise<ClaudeRuntime | null>): AIProvider {
  return {
    meta: {
      id: "claude",
      label: "Claude (sin API key)",
      keyHelpUrl: "",
      requiresKey: false,
      capabilities: { structuredOutput: false, webSearch: true, images: true },
    },
    async listModels() { return []; },
    async complete(req: AIRequest): Promise<AIResponse> {
      const runtime = await load();
      if (!runtime) {
        throw new AIProviderError("Esta versión solo funciona abierta dentro de Claude, que es quien responde.", "config");
      }
      if (req.web && !runtime.canSearch) {
        throw new AIProviderError("La búsqueda web no está disponible en este Claude. Pega los avisos a mano.", "config");
      }
      if (req.images?.length && !runtime.canImages) {
        throw new AIProviderError("Este Claude no puede leer imágenes. Pega el texto del aviso.", "config");
      }
      const input = toInput(req.messages);
      const effort = req.effort ?? "fast";
      const started = Date.now();
      try {
        const { text, sources, model } = await runtime.run(input, {
          effort, thinking: req.thinking, web: Boolean(req.web), images: req.images, signal: req.signal,
        });
        if (!text.trim()) throw new AIProviderError("Claude devolvió una respuesta vacía. Intenta de nuevo.", "empty");
        usage[req.effort ?? "fast"] += 1;
        if (req.web) usage.web += 1;
        // Characters, not tokens: the host reports no token count, so none is claimed.
        callLog.push({
          task: req.task ?? "Otra consulta", asked: effort, model: model ?? "no informado", thinking: req.thinking ?? "",
          seconds: Math.round((Date.now() - started) / 100) / 10, sent: input.length, received: text.length,
        });
        if (callLog.length > 30) callLog.shift();
        return { text, sources };
      } catch (e) {
        throw e instanceof AIProviderError ? e : mapError(e);
      }
    },
  };
}
