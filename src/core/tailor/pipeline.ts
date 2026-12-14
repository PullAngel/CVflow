/**
 * Tailor pipeline — orchestrates PromptEngine + AIProvider + validation.
 * Pure application logic: no UI, no storage, no vendor knowledge.
 *
 * Reliability: every JSON response is parsed and schema-validated; on
 * failure, ONE automatic retry is issued feeding the parse error back to
 * the model at low temperature. Beyond that, the error surfaces to the UI.
 *
 * Privacy: the user's real name and company are substituted into companion
 * documents LOCALLY — the AI only ever sees the [Nombre]/[Empresa] markers.
 */
import {
  CompanionDocsSchema, JobAnalysisSchema,
  type CompanionDocs, type JobAnalysis, type JobPosting, type Profile,
  type ProfessionalBase, type ResumeSnapshot, type Settings,
} from "../domain/model";
import { AIProviderError, extractJson, type AIMessage, type AIProvider } from "../ai/AIProvider";
import { getProvider } from "../ai/providers";
import {
  buildAnalysisPrompt, buildCompanionPrompt, buildCvImportPrompt, buildProposalPrompt,
} from "../prompt/PromptEngine";
import { ExtractedCvSchema, type ExtractedCv } from "../import/cvImport";
import {
  companionDocsResponseSchema, cvImportResponseSchema, jobAnalysisResponseSchema,
  proposalsResponseSchema,
  type ResponseSchema,
} from "../ai/responseSchemas";
import { buildItemCatalog } from "./buildResume";
import { validateProposals, type ItemCatalog, type ValidationResult } from "./proposals";

interface ProviderCfg { provider: AIProvider; apiKey: string; model: string }

function providerConfig(settings: Settings): ProviderCfg {
  const provider = getProvider(settings.aiProviderId);
  return {
    provider,
    apiKey: settings.apiKeys[provider.meta.id] ?? "",
    model: settings.favoriteModels[provider.meta.id] ?? "",
  };
}

/** Call the provider expecting JSON; retry once with the parse error fed back. */
async function completeJson<T>(
  cfg: ProviderCfg,
  messages: AIMessage[],
  parse: (raw: unknown) => T,
  temperature: number,
  responseSchema: ResponseSchema,
  signal?: AbortSignal,
): Promise<T> {
  const call = async (msgs: AIMessage[], temp: number) => {
    const res = await cfg.provider.complete(
      // Providers that cannot constrain decoding simply ignore the schema
      // and rely on the prompt contract plus `extractJson`.
      { messages: msgs, json: true, temperature: temp, responseSchema, signal },
      { apiKey: cfg.apiKey, model: cfg.model },
    );
    return parse(extractJson(res.text));
  };
  try {
    return await call(messages, temperature);
  } catch (firstError) {
    // Transport/credential/model failures must surface immediately —
    // retrying a 401 or a retired model only doubles cost and latency.
    if (firstError instanceof AIProviderError) throw firstError;
    // Format/schema failures get ONE corrective retry at low temperature.
    const detail = firstError instanceof Error ? firstError.message.slice(0, 400) : "formato inválido";
    try {
      return await call(
        [...messages, {
          role: "user",
          content: `Tu respuesta anterior no cumplió el esquema JSON solicitado (${detail}). Responde nuevamente SOLO con el JSON válido según el esquema, sin texto adicional.`,
        }],
        0.1,
      );
    } catch (secondError) {
      if (secondError instanceof AIProviderError) throw secondError;
      throw new AIProviderError(
        "La IA no logró producir una respuesta con el formato esperado. Intenta de nuevo o cambia de modelo en Ajustes.",
        "format", secondError,
      );
    }
  }
}

export async function analyzeJob(
  job: JobPosting, base: ProfessionalBase, profile: Profile, settings: Settings,
  signal?: AbortSignal,
): Promise<JobAnalysis> {
  return completeJson(
    providerConfig(settings),
    buildAnalysisPrompt(job, base, profile),
    (raw) => JobAnalysisSchema.parse(raw),
    0.2,
    jobAnalysisResponseSchema,
    signal,
  );
}

export async function proposeChanges(
  snapshot: ResumeSnapshot, analysis: JobAnalysis, profile: Profile,
  base: ProfessionalBase, settings: Settings, userAnswers = "", signal?: AbortSignal,
): Promise<ValidationResult & { catalog: ItemCatalog }> {
  const catalog = buildItemCatalog(base, profile);
  const visibleIds = new Set(snapshot.sections.flatMap((s) => s.items.map((i) => i.id)));
  const excludedItems = [...catalog.entries()]
    .filter(([itemId]) => !visibleIds.has(itemId))
    .map(([itemId, e]) => ({ id: itemId, section: e.sectionId, title: e.item.title }));

  const raw = await completeJson(
    providerConfig(settings),
    buildProposalPrompt(snapshot, analysis, profile, userAnswers, excludedItems),
    (r) => (Array.isArray(r) ? (r as unknown[]) : []),
    0.35,
    proposalsResponseSchema,
    signal,
  );
  return { ...validateProposals(raw, base, profile, catalog, userAnswers), catalog };
}

export async function generateCompanionDocs(
  snapshot: ResumeSnapshot, analysis: JobAnalysis, job: JobPosting,
  profile: Profile, base: ProfessionalBase, settings: Settings, signal?: AbortSignal,
): Promise<CompanionDocs> {
  const docs = await completeJson(
    providerConfig(settings),
    buildCompanionPrompt(snapshot, analysis, job, profile),
    (raw) => CompanionDocsSchema.parse(raw),
    0.5,
    companionDocsResponseSchema,
    signal,
  );
  // Local substitution: real identity never travels to the provider.
  const fill = (text: string) =>
    text
      .replace(/\[Nombre\]/g, base.personal.fullName || "[Nombre]")
      .replace(/\[Empresa\]/g, job.company || "[Empresa]");
  return {
    email: { subject: fill(docs.email.subject), body: fill(docs.email.body) },
    coverLetter: fill(docs.coverLetter),
    referralMessage: fill(docs.referralMessage),
    recruiterMessage: fill(docs.recruiterMessage),
    whyCompany: fill(docs.whyCompany),
  };
}

export async function extractCv(
  redactedText: string, settings: Settings, signal?: AbortSignal,
): Promise<ExtractedCv> {
  return completeJson(
    providerConfig(settings),
    buildCvImportPrompt(redactedText),
    (raw) => ExtractedCvSchema.parse(raw),
    0.1,
    cvImportResponseSchema,
    signal,
  );
}
