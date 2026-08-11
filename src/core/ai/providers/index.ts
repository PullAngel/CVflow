/**
 * Provider registry. Adding a provider = implement AIProvider + add it here.
 * Ollama/OpenAI/Claude/OpenRouter adapters go in this folder (see ROADMAP).
 */
import type { AIProvider } from "../AIProvider";
import { geminiProvider } from "./gemini";

export const providers: Record<string, AIProvider> = {
  [geminiProvider.meta.id]: geminiProvider,
};

export const getProvider = (providerId: string): AIProvider =>
  providers[providerId] ?? geminiProvider;

/**
 * Default model for a freshly configured key, chosen from what discovery
 * actually returned — still no model name hardcoded anywhere.
 *
 * Order of preference: a full Flash model (the speed/quality balance this
 * flow needs; Pro is slower and dearer for no gain when rewriting a CV, Lite
 * is weaker at following a JSON schema), then a stable release over a
 * preview (previews carry tighter rate limits, which is exactly what breaks
 * the five-minute goal), then the highest version number.
 *
 * The version comparison is the point. Discovery returns models sorted
 * alphabetically by label, so picking the first match chose "Gemini 2.5
 * Flash" over "Gemini 3.6 Flash" — a default that silently aged every time
 * Google shipped a version, and eventually landed on a model retired for new
 * keys. Comparing numerically means the newest always wins, including past
 * version 10 (where comparing "10" and "9" as text gets it backwards).
 */
export function pickDefaultModel(models: { id: string }[]): string {
  if (!models.length) return "";
  const isFlash = (id: string) => /flash/i.test(id) && !/lite|8b/i.test(id);
  const isStable = (id: string) => !/preview|experimental|exp-|thinking/i.test(id);
  const version = (id: string) => Number(id.match(/\d+(?:\.\d+)?/)?.[0] ?? 0);
  const better = (a: string, b: string) =>
    isFlash(a) !== isFlash(b) ? isFlash(a)
      : isStable(a) !== isStable(b) ? isStable(a)
        : version(a) > version(b);
  return models.reduce((best, m) => (better(m.id, best.id) ? m : best)).id;
}
