/**
 * Provider registry. Adding a provider = implement AIProvider + add it here.
 * Ollama/OpenAI/Claude/OpenRouter adapters go in this folder (see ROADMAP).
 */
import type { AIProvider, AIRequest } from "../AIProvider";
import { geminiProvider } from "./gemini";

export let providers: Record<string, AIProvider> = {
  [geminiProvider.meta.id]: geminiProvider,
};
let fallback: AIProvider = geminiProvider;

/**
 * A build that can only talk to one engine (the Claude artifact has no way to
 * reach Google) registers it as the only one, so nothing stale can be selected
 * from settings saved by another build.
 */
export function useOnlyProvider(provider: AIProvider): void {
  providers = { [provider.meta.id]: provider };
  fallback = provider;
}

export const getProvider = (providerId: string): AIProvider => providers[providerId] ?? fallback;

/** A provider that needs no key is ready as it is; the rest need key and model. */
export function isAIReady(
  settings: { aiProviderId: string; apiKeys: Record<string, string>; favoriteModels: Record<string, string> },
): boolean {
  const p = getProvider(settings.aiProviderId);
  return !p.meta.requiresKey || Boolean(settings.apiKeys[p.meta.id] && settings.favoriteModels[p.meta.id]);
}

/**
 * The request behind Settings' "Probar conexión".
 *
 * It lives here, not in the component, because its shape encodes provider
 * knowledge: it must NOT cap `maxOutputTokens`. Every current Gemini model
 * reasons before answering and bills that reasoning against the same budget
 * as the visible text, so the old cap of 10 was spent thinking and the test
 * reported failure for a model that worked perfectly. Cost is unaffected —
 * billing counts tokens actually produced, and the answer here is one word.
 */
export const connectionTestRequest = (): AIRequest => ({
  messages: [{ role: "user", content: "Responde exactamente: ok" }],
});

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
