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
  CompanionDocsSchema, JobAnalysisSchema, ProfileSchema,
  type ApplicationKit, type ChangeProposal, type CompanionDocs, type JobAnalysis, type JobPosting, type Profile,
  type Preferences, type ProfessionalBase, type ResumeSnapshot, type Settings,
} from "../domain/model";
import { AIProviderError, extractJson, type AIMessage, type AIProvider, type AIRequest } from "../ai/AIProvider";
import { WRITING_THINKING, type Effort } from "../ai/providers/claudeModels";
import { getProvider } from "../ai/providers";
import {
  buildAnalysisPrompt, buildAnswerPrompt, buildCompanionPrompt, buildCvImportPrompt, buildProposalPrompt,
  buildRepairPrompt, buildSummaryPrompt, type RequirementLine,
} from "../prompt/PromptEngine";
import { companionStyleBlocks, styleBlockFor, type StylePick } from "../style/styles";
import type { Line } from "../match/lines";
import type { Row } from "../match/matrix";
import { gapQuestions, matchPosting, postingTitle } from "../match/posting";
import { says } from "../match/words";
import { checkText, guardContext, readAnswers } from "./guard";
import { localChanges } from "./localChanges";
import { z } from "zod";
import { ExtractedCvSchema, type ExtractedCv } from "../import/cvImport";
import { buildDuplicatePrompt, parseDuplicateAnswer, type DuplicatePair } from "../import/duplicates";
import { normalizeExtracted } from "../import/cvNormalize";
import {
  companionDocsResponseSchema, cvImportResponseSchema, translationResponseSchema,
  answerResponseSchema, summaryResponseSchema, duplicateResponseSchema, jobAnalysisResponseSchema,
  proposalsResponseSchema,
  type ResponseSchema,
} from "../ai/responseSchemas";
import { buildItemCatalog } from "./buildResume";
import {
  buildPageTextPrompt, getPageFetcher, groundedShare, GROUNDED_MIN, htmlToText, looksBlocked, looksGone, PageFetchError, readJobPostingLd,
} from "../offer/pageRead";
import { canonicalLink } from "../offer/links";
import {
  buildSearchPrompt, distinctAngles, mergeFound, parseFound, pickAngles, searchAngles, type FoundJob,
} from "../search/reverseSearch";
import { reviewPrompt, reviewRows } from "../applications/applications";
import type { Application } from "../domain/model";
import type { SearchFilters } from "../search/filters";
import { searchBatches } from "../search/sources";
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
  how: Pick<AIRequest, "thinking" | "task"> = {},
): Promise<T> {
  const call = async (msgs: AIMessage[], temp: number) => {
    const res = await cfg.provider.complete(
      // Providers that cannot constrain decoding simply ignore the schema
      // and rely on the prompt contract plus `extractJson`.
      { messages: msgs, json: true, temperature: temp, responseSchema, signal, effort, ...how },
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

const writing = (task: string) => ({ thinking: WRITING_THINKING, task });

export async function analyzeJob(
  job: JobPosting, base: ProfessionalBase, profile: Profile, settings: Settings,
  signal?: AbortSignal, kit?: ApplicationKit,
): Promise<JobAnalysis> {
  const analysis = await completeJson(
    providerConfig(settings),
    buildAnalysisPrompt(job, base, profile),
    (raw) => JobAnalysisSchema.parse(raw),
    0.2,
    jobAnalysisResponseSchema,
    signal,
    "fast",
    writing("Analizar el aviso"),
  );
  return checkedAnalysis(analysis, job, base, profile, kit);
}

/**
 * What is met and what is missing is decided here, line by line, not by the
 * model: it answers from the same words but cannot be held to a proof.
 */
export function checkedAnalysis(
  analysis: JobAnalysis, job: JobPosting, base: ProfessionalBase, profile: Profile, kit?: ApplicationKit,
): JobAnalysis {
  const rows = matchPosting({ job, analysis, base, profile, kit });
  if (!rows.length) return analysis;
  const names = (verdict: string) => rows.filter((r) => r.verdict === verdict && r.req.area !== "personal").map((r) => r.req.term);
  const gaps = gapQuestions(rows).map((q) => q.question);
  // The AI may ask for context too, but not twice about the same thing.
  const extra = analysis.questions.filter((q) => !rows.some((r) => r.req.area !== "personal" && says(q, r.req.term)));
  return { ...analysis, matched: names("cumple"), missing: names("no cumple"), questions: [...gaps, ...extra.slice(0, 2)] };
}

/** The table as the AI sees it: only what can be shown in a CV, never permits, shifts or places. */
export function tableForAI(rows: Row[]): RequirementLine[] {
  return rows.filter((r) => r.req.area === "habilidad").map((r) => ({
    pide: r.req.term,
    exigencia: r.req.kind,
    estado: r.level === "en formación" ? "aprendiendo" : r.verdict === "cumple" ? "tiene" : "no tiene",
    ...(r.proof && r.verdict === "cumple" ? { prueba: { itemId: r.proof.itemId, texto: r.proof.text } } : {}),
  }));
}

/** What the person answered about this posting, as lines that can prove something. */
const answerLines = (raw: string): Line[] => readAnswers(raw).yes.map((text, i) => (
  { id: `respuesta:${i}`, itemId: "", section: "summary" as const, text, level: "usado" as const }));

export interface ProposeContext {
  job?: JobPosting;
  kit?: ApplicationKit;
  /** Another model for the writing: used only to compare. */
  effort?: Effort;
}

export async function proposeChanges(
  snapshot: ResumeSnapshot, analysis: JobAnalysis, profile: Profile,
  base: ProfessionalBase, settings: Settings, userAnswers = "", signal?: AbortSignal, context: ProposeContext = {},
): Promise<ValidationResult & { catalog: ItemCatalog }> {
  const { job, kit } = context;
  const cfg = providerConfig(settings);
  const effort = context.effort ?? (settings.deepTailor ? "deep" : "fast");
  const catalog = buildItemCatalog(base, profile);
  const visibleIds = new Set(snapshot.sections.flatMap((s) => s.items.map((i) => i.id)));
  const excludedItems = [...catalog.entries()]
    .filter(([itemId]) => !visibleIds.has(itemId))
    .map(([itemId, e]) => ({ id: itemId, section: e.sectionId, title: e.item.title }));
  const rows = job ? matchPosting({ job, analysis, base, profile, kit, extra: answerLines(userAnswers) }) : [];

  const asArray = (r: unknown) => (Array.isArray(r) ? (r as unknown[]) : []);
  const raw = await completeJson(
    cfg,
    buildProposalPrompt(snapshot, analysis, profile, userAnswers, excludedItems, styleBlockFor("summary", profile, settings), tableForAI(rows)),
    asArray,
    0.35,
    proposalsResponseSchema,
    signal,
    effort,
    writing("Proponer cambios"),
  );
  const check = (list: unknown[]) => validateProposals(list, base, profile, catalog, userAnswers, rows);
  let result = check(raw);

  // What was stopped only for its words goes back once. If it fails or comes
  // back with the same problem, the first verdict stands.
  const stopped = result.discarded.filter((d) => d.retry);
  if (stopped.length) {
    try {
      const fixed = await completeJson(
        cfg, buildRepairPrompt(stopped.map((d) => ({ proposal: d.retry!.raw, words: d.retry!.words })), profile, profile.rules.forbiddenWords),
        asArray, 0.2, proposalsResponseSchema, signal, effort, writing("Corregir lo que se frenó"),
      );
      const again = check(fixed);
      const saved = new Set([...again.proposals, ...again.confirm].map((p) => p.description));
      result = {
        proposals: [...result.proposals, ...again.proposals],
        confirm: [...result.confirm, ...again.confirm],
        discarded: result.discarded.filter((d) => !d.retry || !saved.has(d.description)),
      };
    } catch (e) {
      if (signal?.aborted) throw e;
    }
  }

  // The device's own changes come first and replace the AI's of the same kind.
  const local = job ? localChanges({ snapshot, rows, base, profile, catalog, title: postingTitle(job, analysis) }) : [];
  const doneHere = (p: ChangeProposal) =>
    (rows.length > 0 && (p.kind === "reorder-skills" || p.kind === "reorder-bullets" || p.kind === "reorder-items"))
    || local.some((l) => l.kind === p.kind && l.itemId === p.itemId && l.section === p.section);
  return { ...result, proposals: [...local, ...result.proposals.filter((p) => !doneHere(p))], catalog };
}

export async function generateCompanionDocs(
  snapshot: ResumeSnapshot, analysis: JobAnalysis, job: JobPosting,
  profile: Profile, base: ProfessionalBase, settings: Settings, signal?: AbortSignal,
  pick?: StylePick,
): Promise<CompanionDocs> {
  const docs = await completeJson(
    providerConfig(settings),
    buildCompanionPrompt(snapshot, analysis, job, profile, companionStyleBlocks(profile, settings, pick)),
    (raw) => CompanionDocsSchema.parse(raw),
    0.5,
    companionDocsResponseSchema,
    signal,
    "fast",
    writing("Correo y mensajes"),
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
): Promise<{ jobs: FoundJob[]; hidden: number; failed: string[] }> {
  const cfg = providerConfig(settings);
  const angles = pickAngles(distinctAngles(searchAngles(base, profiles)), filters);
  // Keywords alone are enough to search when no profile applies.
  if (!angles.length && !filters.keywords.trim()) return { jobs: [], hidden: 0, failed: [] };
  const sources = searchBatches(filters.sources ?? [], filters.deep === true);

  // Two searches side by side, or one per group of sites when the person asks
  // for a deep one: a slow or failing search costs its own results, not
  // everyone else's.
  const settled = await Promise.allSettled(sources.map(async (source) => {
    const res = await cfg.provider.complete(
      { messages: buildSearchPrompt(angles, preferences, filters, Date.now(), source), json: true, temperature: 0.3, signal, effort: "deep", web: true },
      { apiKey: cfg.apiKey, model: cfg.model },
    );
    let raw: unknown;
    try {
      raw = extractJson(res.text);
    } catch (e) {
      throw new AIProviderError("La búsqueda no devolvió la lista en el formato esperado. Intenta de nuevo.", "format", e);
    }
    return parseFound(raw, res.sources ?? [], base, profiles, { maxAge: filters.maxAge });
  }));

  const ok = settled.flatMap((r) => (r.status === "fulfilled" ? [r.value] : []));
  const failed = sources.filter((_, i) => settled[i].status === "rejected").map((s) => s.label);
  // Nothing came back: report the first error as the search's own.
  if (!ok.length) throw (settled.find((r) => r.status === "rejected") as PromiseRejectedResult).reason;
  return { ...mergeFound(ok), failed };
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

/**
 * Read a posting from the page itself, opened by a connector of the person's.
 * JSON-LD first (no model involved); otherwise Claude separates the posting
 * from the page text, and the answer must be made of that text's words.
 */
export async function readOfferPage(url: string, settings: Settings, signal?: AbortSignal): Promise<PageRead> {
  const fetcher = getPageFetcher();
  if (!fetcher) throw new PageFetchError("Aquí no hay un conector que pueda abrir páginas.", "not-connected");
  const asked = canonicalLink(url);
  const page = await fetcher.fetch(asked, signal);
  if (signal?.aborted) throw new PageFetchError("Cancelado.", "failed");
  const wall = looksBlocked(page);
  if (wall === "login") throw new PageFetchError(`${page.via} abrió la página, pero el sitio mostró un pedido de iniciar sesión en vez del aviso.`, "login");
  if (wall === "blocked") throw new PageFetchError(`${page.via} abrió la página, pero el sitio mostró una verificación anti-robots en vez del aviso.`, "blocked");
  // Before Claude reads anything: a page of other postings must not be taken
  // for the one asked for.
  if (looksGone(asked, page)) throw new PageFetchError("Este aviso ya no está: el sitio mandó a otra página en vez del aviso, así que lo cerraron o lo borraron.", "gone");

  if (page.format === "html") {
    const ld = readJobPostingLd(page.body);
    if (ld) return { data: ld, via: page.via, method: "jsonld" };
  }
  const pageText = page.format === "html" ? htmlToText(page.body) : page.body.trim();
  if (pageText.length < 200) throw new PageFetchError(`${page.via} devolvió una página casi vacía.`, "empty");

  const cfg = providerConfig(settings);
  const res = await cfg.provider.complete(
    { messages: [{ role: "user", content: buildPageTextPrompt(url, pageText) }], temperature: 0, signal, effort: "fast" },
    { apiKey: cfg.apiKey, model: cfg.model },
  );
  const read = parseOffer(res.text);
  if (!read || read.isJobPosting === false || !String(read.text ?? "").trim()) {
    throw new PageFetchError(`${page.via} abrió la página, pero no encontré un aviso de trabajo en ella.`, "empty");
  }
  // A page can open fine and still lack the posting's body (seen on Bumeran):
  // better to say so than to hand over a title and the company's blurb.
  if (read.complete === false || String(read.text).split(/\s+/).filter(Boolean).length < MIN_POSTING_WORDS) {
    throw new PageFetchError(`${page.via} abrió la página, pero no trajo la descripción del puesto.`, "empty");
  }
  const share = groundedShare(String(read.text), pageText);
  if (share < GROUNDED_MIN) {
    throw new PageFetchError(`La transcripción no coincide con el texto de la página (${Math.round(share * 100)}% de sus palabras están en ella), así que no la uso.`, "failed");
  }
  return { data: read, via: page.via, method: "claude" };
}

/** Fewer words than this is a title and a line, not a posting. */
export const MIN_POSTING_WORDS = 12;

export interface PageRead { data: OfferRead; via: string; method: "jsonld" | "claude" }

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

/* --------------------------- texts in a chosen style ----------------------- */

/** A text the AI wrote, checked against the person's own material. */
export interface CheckedText {
  text: string;
  /** Figures, technologies or names nothing in the Base backs: cannot be accepted as is. */
  blocked: string[];
  /** Wording that may claim more than the Base does. */
  warnings: string[];
}

/** The same check a tailoring proposal goes through, for one free text. */
export function checkWritten(text: string, base: ProfessionalBase, profile?: Profile): CheckedText {
  const holder = profile ?? ProfileSchema.parse({ id: "", name: "", createdAt: 0, updatedAt: 0 });
  const { blocked, confirm, warnings } = checkText(text, guardContext(base, holder));
  // Here there is no card to confirm on, so a doubt is a warning to read.
  return { text, blocked, warnings: [...warnings, ...confirm.map((c) => c.term)] };
}

/**
 * Propose a «Sobre mí» for one profile in the chosen style. Nothing is saved:
 * the person reviews it like any other change before it replaces anything.
 */
export async function proposeSummary(
  base: ProfessionalBase, profile: Profile, settings: Settings, pick?: StylePick, signal?: AbortSignal,
): Promise<CheckedText> {
  const { summary } = await completeJson(
    providerConfig(settings),
    buildSummaryPrompt(base, profile, styleBlockFor("summary", profile, settings, pick)),
    (raw) => z.object({ summary: z.string().min(1) }).parse(raw),
    0.5,
    summaryResponseSchema,
    signal,
    "fast",
    writing("Resumen profesional"),
  );
  return checkWritten(summary.trim(), base, profile);
}

/** Draft an answer for the bank in the chosen style. Empty when the Base does not say it. */
export async function draftAnswer(
  question: string, base: ProfessionalBase, profile: Profile | undefined, settings: Settings,
  pick?: StylePick, signal?: AbortSignal,
): Promise<{ short: CheckedText; long: CheckedText }> {
  const language = profile?.rules.language ?? "es";
  const holder = profile ?? { styles: undefined, rules: { language } as Profile["rules"] };
  const got = await completeJson(
    providerConfig(settings),
    buildAnswerPrompt(question, base, language, styleBlockFor("answer", holder, settings, pick)),
    (raw) => z.object({ short: z.string().default(""), long: z.string().default("") }).parse(raw),
    0.4,
    answerResponseSchema,
    signal,
    "fast",
    writing("Respuesta para el banco"),
  );
  return { short: checkWritten(got.short.trim(), base, profile), long: checkWritten(got.long.trim(), base, profile) };
}
