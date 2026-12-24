/** One call from a posting to its table, used by every screen and every step. */
import type { ApplicationKit, JobAnalysis, JobPosting, ProfessionalBase, Profile } from "../domain/model";
import type { Line } from "./lines";
import { buildMatrix, type Row } from "./matrix";
import { mergeAnalysis, readRequirements } from "./requirements";
import { contentStems } from "./words";

/** How the person names what they do, so any trade's words are recognised in prose. */
export const ownNames = (base: ProfessionalBase): string[] => [...new Set([
  ...base.skills.flatMap((s) => [s.name, ...s.aliases]),
  ...[...base.experiences, ...base.projects].flatMap((e) => e.technologies),
].map((n) => n.trim()).filter((n) => n.length > 1))];

/**
 * The job's name as the posting gives it. The AI's reading is used only when
 * its words are in the posting: the headline is built from this.
 */
export function postingTitle(job: Pick<JobPosting, "rawText" | "reading">, analysis?: Pick<JobAnalysis, "roleTitle"> | null): string {
  const said = new Set(contentStems(job.rawText));
  const fromAi = analysis?.roleTitle?.trim() ?? "";
  if (fromAi && contentStems(fromAi).every((s) => said.has(s))) return fromAi;
  if (job.reading?.title) return job.reading.title.trim();
  const first = job.rawText.split("\n").map((l) => l.replace(/^[#*\s]+/, "").trim()).find(Boolean) ?? "";
  return first.split(/\s+/).length <= 12 && !/[.:]$/.test(first) ? first : "";
}

export function matchPosting(input: {
  job: Pick<JobPosting, "rawText" | "reading">; analysis?: JobAnalysis | null;
  base: ProfessionalBase; profile: Profile; kit?: ApplicationKit; extra?: Line[]; today?: Date;
}): Row[] {
  const { job, analysis, base, profile, kit, extra, today } = input;
  const requirements = mergeAnalysis(readRequirements(job.rawText, ownNames(base)), job.rawText, analysis?.requirements);
  return buildMatrix({ requirements, base, profile, kit, extra, today, title: postingTitle(job, analysis) });
}

const EN = new Set("the and with for you your our are will have this that from work experience team we is of to in or as who what be on at by".split(" "));
const ES = new Set("el la los las de del que con para por una un en es se su nuestro experiencia buscamos trabajo equipo al como y o".split(" "));

/** Spanish or English, counted by the small words. Null when the text is too short to tell. */
export function languageOf(text: string): "es" | "en" | null {
  const words = text.toLowerCase().match(/\p{L}+/gu) ?? [];
  const en = words.filter((w) => EN.has(w)).length;
  const es = words.filter((w) => ES.has(w)).length;
  if (en + es < 8) return null;
  return en > es * 1.5 ? "en" : es > en * 1.5 ? "es" : null;
}

/** What to ask before writing: strict requirements with no trace in the Base, a few at most. */
export function gapQuestions(rows: Row[], max = 3): { term: string; question: string }[] {
  return rows
    .filter((r) => r.req.area === "habilidad" && r.verdict === "no cumple" && r.level === "sin prueba"
      && (r.req.kind === "excluyente" || r.req.kind === "obligatorio"))
    .sort((a, b) => Number(b.req.kind === "excluyente") - Number(a.req.kind === "excluyente"))
    .slice(0, max)
    .map((r) => ({ term: r.req.term, question: `¿Tienes experiencia con ${r.req.term}?` }));
}
