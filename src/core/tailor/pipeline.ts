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
  type Preferences, type ProfessionalBase, type ResumeSnapshot, type Settings,
} from "../domain/model";
import { AIProviderError, extractJson, type AIMessage, type AIProvider } from "../ai/AIProvider";
import type { Effort } from "../ai/providers/claudeModels";
import { getProvider } from "../ai/providers";
import {
  buildAnalysisPrompt, buildCompanionPrompt, buildCvImportPrompt, buildProposalPrompt,
} from "../prompt/PromptEngine";
import { ExtractedCvSchema, type ExtractedCv } from "../import/cvImport";
import { buildDuplicatePrompt, parseDuplicateAnswer, type DuplicatePair } from "../import/duplicates";
import { normalizeExtracted } from "../import/cvNormalize";
import {
  companionDocsResponseSchema, cvImportResponseSchema, translationResponseSchema, duplicateResponseSchema, jobAnalysisResponseSchema,
  proposalsResponseSchema,
  type ResponseSchema,
} from "../ai/responseSchemas";
import { buildItemCatalog } from "./buildResume";
import {
  buildSearchPrompt, distinctAngles, parseFound, pickAngles, searchAngles, type FoundJob,
} from "../search/reverseSearch";
import { reviewPrompt, reviewRows } from "../applications/applications";
import type { Application } from "../domain/model";
import type { SearchFilters } from "../search/filters";
import { buildLinkPrompt, buildPhotoPrompt, parseOffer, verifyLinkRead, type LinkRead, type OfferRead } from "../offer/reader";
import { validateProposals, type ItemCatalog, type ValidationResult } from "./proposals";
import {
  buildTranslationPrompt, glossaryProposals, parseTranslations,
  type TranslatableText, type TranslationProposal,
} from "../i18n/english";

/** Texts per call: enough to be cheap, few enough that none gets skipped. */
const TRANSLATION_BATCH = 40;

/**
 * Propose English versions of CV texts. Language names come from the fixed
 * glossary; the rest goes to the light model in batches. Nothing is saved:
 * the person accepts each proposal first.
 */
export async function proposeTranslations(
  texts: readonly TranslatableText[], settings: Settings, signal?: AbortSignal,
  onProgress?: (done: number, total: number) => void,
): Promise<TranslationProposal[]> {
  const fixed = glossaryProposals(texts);
  const known = new Set(fixed.map((f) => f.source));
  const rest = texts.filter((t) => !known.has(t.source));
  const out: TranslationProposal[] = [...fixed];
  const cfg = providerConfig(settings);
  for (let i = 0; i < rest.length; i += TRANSLATION_BATCH) {
    const chunk = rest.slice(i, i + TRANSLATION_BATCH);
    const got = await completeJson(
      cfg,
      [{ role: "user", content: buildTranslationPrompt(chunk) }],
      (raw) => {
        const parsed = parseTranslations(raw, chunk);
        if (!parsed.length) throw new Error("no devolvió ninguna traducción");
        return parsed;
      },
      0.1,
      translationResponseSchema,
      signal,
    );
    out.push(...got);
    onProgress?.(Math.min(i + TRANSLATION_BATCH, rest.length), rest.length);
  }
  return out;
}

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
  effort: Effort = "fast",
): Promise<T> {
  const call = async (msgs: AIMessage[], temp: number) => {
    const res = await cfg.provider.complete(
      // Providers that cannot constrain decoding simply ignore the schema
      // and rely on the prompt contract plus `extractJson`.
      { messages: msgs, json: true, temperature: temp, responseSchema, signal, effort },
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
    settings.deepTailor ? "deep" : "fast",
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
    (raw) => ExtractedCvSchema.parse(normalizeExtracted(raw)),
    0.1,
    cvImportResponseSchema,
    signal,
  );
}

/**
 * Asks whether resembling entries are the same one. Titles only. Any failure
 * leaves the questions unanswered, and the person decides by hand.
 */
export async function judgeDuplicates(
  pairs: readonly DuplicatePair[], settings: Settings, signal?: AbortSignal,
): Promise<Map<string, boolean>> {
  if (!pairs.length) return new Map();
  try {
    return await completeJson(
      providerConfig(settings),
      buildDuplicatePrompt(pairs),
      (raw) => parseDuplicateAnswer(raw),
      0,
      duplicateResponseSchema,
      signal,
    );
  } catch {
    return new Map();
  }
}

/**
 * Reverse search. The one step that runs on the strong model with web access:
 * it judges many pages at once, which is where the light model falls short.
 * Only entries whose link the search really returned survive `parseFound`.
 */
export async function searchJobs(
  base: ProfessionalBase, profiles: Profile[], preferences: Preferences,
  settings: Settings, filters: SearchFilters, signal?: AbortSignal,
): Promise<{ jobs: FoundJob[]; hidden: number }> {
  const cfg = providerConfig(settings);
  const angles = pickAngles(distinctAngles(searchAngles(base, profiles)), filters);
  // Keywords alone are enough to search when no profile applies.
  if (!angles.length && !filters.keywords.trim()) return { jobs: [], hidden: 0 };
  const res = await cfg.provider.complete(
    { messages: buildSearchPrompt(angles, preferences, filters), json: true, temperature: 0.3, signal, effort: "deep", web: true },
    { apiKey: cfg.apiKey, model: cfg.model },
  );
  let raw: unknown;
  try {
    raw = extractJson(res.text);
  } catch (e) {
    throw new AIProviderError("La búsqueda no devolvió la lista en el formato esperado. Intenta de nuevo.", "format", e);
  }
  return parseFound(raw, res.sources ?? [], base, profiles, { maxAge: filters.maxAge });
}

/**
 * Follow-up review of the active applications, on the light model. Only what
 * `reviewRows` lists leaves the device: never notes, contacts or résumés.
 */
export async function reviewFollowUp(items: Application[], settings: Settings, signal?: AbortSignal): Promise<string> {
  const rows = reviewRows(items);
  if (!rows.length) throw new AIProviderError("No tienes postulaciones activas para revisar.", "empty");
  const cfg = providerConfig(settings);
  const res = await cfg.provider.complete(
    { messages: [{ role: "user", content: reviewPrompt(rows, Date.now()) }], temperature: 0.4, signal, effort: "fast" },
    { apiKey: cfg.apiKey, model: cfg.model },
  );
  return res.text.trim();
}

/**
 * Bring a posting in from its address. Claude cannot open pages, so this is a
 * web search for that page; `verifyLinkRead` accepts only what really came from it.
 */
export async function readOfferLink(url: string, settings: Settings, signal?: AbortSignal): Promise<LinkRead> {
  const cfg = providerConfig(settings);
  if (!cfg.provider.meta.capabilities.webSearch) {
    throw new AIProviderError("Aquí no está disponible la búsqueda web, así que no puedo leer links. Pega el texto o sube una captura.", "config");
  }
  const res = await cfg.provider.complete(
    { messages: [{ role: "user", content: buildLinkPrompt(url) }], temperature: 0.1, signal, effort: "fast", web: true },
    { apiKey: cfg.apiKey, model: cfg.model },
  );
  return verifyLinkRead(res, url);
}

/** Transcribe a posting from up to four screenshots. Null when it is not a posting. */
export async function readOfferImages(images: Blob[], settings: Settings, signal?: AbortSignal): Promise<OfferRead | null> {
  const cfg = providerConfig(settings);
  if (!cfg.provider.meta.capabilities.images) {
    throw new AIProviderError("Aquí Claude no puede leer imágenes. Pega el texto del aviso.", "config");
  }
  const shown = images.slice(0, 4);
  const res = await cfg.provider.complete(
    { messages: [{ role: "user", content: buildPhotoPrompt(shown.length) }], temperature: 0.1, signal, effort: "fast", images: shown },
    { apiKey: cfg.apiKey, model: cfg.model },
  );
  const read = parseOffer(res.text);
  if (!read || read.isJobPosting === false || !String(read.text ?? "").trim()) return null;
  return read;
}
