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
