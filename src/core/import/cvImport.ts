/**
 * Turning an existing CV into base entries.
 *
 * Three rules, the same ones the rest of the app lives by: identity is taken
 * out locally before anything is sent; what comes back is checked against the
 * original text; and nothing enters the base until the user ticks it.
 */
import { z } from "zod";
import {
  id, ProfessionalBaseSchema, type ProfessionalBase,
} from "../domain/model";
import { buildEvidence, unsupportedTerms, type Evidence } from "../tailor/evidence";
import { addPhoto, isPhoto } from "../photo";

/* --------------------------------- contact -------------------------------- */

export interface Contact {
  fullName: string;
  email: string;
  phone: string;
  links: ProfessionalBase["personal"]["links"];
}

const EMAIL = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g;
const URL_LIKE = /\b(?:https?:\/\/|www\.)[^\s|,;]+|\b(?:linkedin\.com|github\.com|gitlab\.com)\/[^\s|,;]+/gi;
const PHONE_LIKE = /\+?\(?\d[\d ().-]{6,}\d/g;
/** "2019 - 2023" and "03/2020 - 2022" have as many digits as a phone. */
const DATE_RANGE = /^\(?(?:\d{1,2}[./-])?(?:19|20)\d{2}\)?\s*[-.]+\s*(?:\d{1,2}[./-])?(?:19|20)\d{2}\)?$/;

const isPhone = (s: string) => s.replace(/\D/g, "").length >= 8 && !DATE_RANGE.test(s.trim());
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Best guess; the user sees it and can correct it before sending. */
export function guessName(text: string): string {
  const line = text.split("\n").map((l) => l.trim()).find(Boolean) ?? "";
  const words = line.split(/\s+/);
  return words.length >= 2 && words.length <= 5 && /^[\p{L} .'-]+$/u.test(line) ? line : "";
}

export function extractContact(text: string, fullName: string): Contact {
  const urls = [...new Set(text.match(URL_LIKE) ?? [])];
  return {
    fullName: fullName.trim(),
    email: text.match(EMAIL)?.[0] ?? "",
    phone: (text.match(PHONE_LIKE) ?? []).find(isPhone)?.trim() ?? "",
    links: urls.map((raw) => {
      const url = /^https?:/i.test(raw) ? raw : `https://${raw}`;
      const kind = /linkedin/i.test(url) ? "linkedin" : /github/i.test(url) ? "github" : "other";
      const label = kind === "linkedin" ? "LinkedIn" : kind === "github" ? "GitHub" : "Web";
      return { id: id(), label, url, kind };
    }),
  };
}

/** The only version of the CV that may leave the device. */
export function redactCvText(text: string, fullName: string): string {
  let out = text
    .replace(EMAIL, "[correo]")
    .replace(URL_LIKE, "[enlace]")
    .replace(PHONE_LIKE, (m) => (isPhone(m) ? "[teléfono]" : m));
  // Whole name first, then each part, so "Ana Pérez" also hides a lone "Pérez".
  const parts = [fullName.trim(), ...fullName.trim().split(/\s+/)].filter((p) => p.length >= 3);
  for (const part of parts) {
    out = out.replace(new RegExp(`(?<![\\p{L}])${escape(part)}(?![\\p{L}])`, "giu"), "[Nombre]");
  }
  return out;
}

/**
 * Text pasted from a two-column PDF interleaves both columns. It shows as wide
 * gaps with a sentence on each side, or as a page of one-or-two-word lines.
 */
export function looksScrambled(text: string): boolean {
  const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);
  if (lines.length < 8) return false;
  const words = (part: string) => part.match(/\p{L}{3,}/gu)?.length ?? 0;
  const split = lines.filter((l) => l.split(/\t+| {3,}/).filter((part) => words(part) >= 3).length >= 2);
  const short = lines.filter((l) => l.split(/\s+/).length <= 2);
  return split.length / lines.length > 0.2 || short.length / lines.length > 0.6;
}

/* ------------------------------- AI response ------------------------------ */

const s = z.string().nullish().transform((v) => (v ?? "").trim());
const list = z.array(z.string()).nullish().transform((v) => (v ?? []).map((x) => x.trim()).filter(Boolean));
const arr = <T extends z.ZodTypeAny>(item: T) => z.array(item).nullish().transform((v) => v ?? []);

export const ExtractedCvSchema = z.object({
  headline: s,
  summary: s,
  location: s,
  experiences: arr(z.object({
    role: s, company: s, location: s, startDate: s, endDate: s,
    summary: s, achievements: list, technologies: list,
  })),
  projects: arr(z.object({ name: s, role: s, description: s, technologies: list })),
  education: arr(z.object({ institution: s, degree: s, field: s, startDate: s, endDate: s, status: s })),
  courses: arr(z.object({ name: s, provider: s, year: s })),
  certifications: arr(z.object({ name: s, issuer: s, year: s })),
  languages: arr(z.object({ name: s, level: s, cefr: s, certification: s })),
  skills: arr(z.object({ name: s, category: s, group: s })),
  activities: arr(z.object({ name: s, detail: s, year: s })),
});
export type ExtractedCv = z.infer<typeof ExtractedCvSchema>;

/* ------------------------------- candidates ------------------------------- */

export type CandidateSection =
  | "experiences" | "projects" | "education" | "courses" | "certifications" | "activities"
  | "languages" | "skills";

export interface Candidate {
  key: string;
  section: CandidateSection;
  title: string;
  detail: string;
  /** Terms the original CV does not contain; such entries start unticked. */
  unverified: string[];
  value: { id: string } & Record<string, unknown>;
}

export interface ImportDraft {
  contact: Contact;
  headline: string;
  summary: string;
  location: string;
  candidates: Candidate[];
}

const LEVELS = ["basic", "intermediate", "advanced", "fluent", "native"] as const;
const CATEGORIES = ["technical", "tool", "soft", "methodology"] as const;
const CEFR = ["A1", "A2", "B1", "B2", "C1", "C2"] as const;

/** A study state is kept only if the CV uses words that say it. */
const STATUS = {
  completed: { label: "recibido", said: /recibid|graduad|egresad|finalizad|complet[oa]\b|graduated|completed/i },
  "in-progress": { label: "en curso", said: /en curso|cursando|actualidad|presente\b|in progress|present\b|ongoing/i },
  incomplete: { label: "sin terminar", said: /incomplet|sin terminar|inconclus|trunc|abandon|unfinished/i },
} as const;

/** A date survives only if its year is really written in the CV. */
function checkedDate(value: string, ev: Evidence): string {
  const match = /^((?:19|20)\d{2})(?:-(0[1-9]|1[0-2]))?$/.exec(value);
  return match && ev.numbers.has(match[1]) ? value : "";
}

/** Does the CV say this job goes on? Looked for next to its start year, not anywhere. */
function saysCurrent(startDate: string, sourceText: string): boolean {
  const NOW = /actualidad|actualmente|\bactual\b|\bpresente\b|\bpresent\b|\bcurrent(?:ly)?\b|a la fecha|\bhoy\b|\btoday\b|\bnow\b/i;
  const year = startDate.slice(0, 4);
  if (!year) return false;
  const lines = sourceText.split("\n");
  return lines.some((line, i) => line.includes(year)
    && (NOW.test(line) || (NOW.test(lines[i + 1] ?? "") && !/(?:19|20)\d{2}/.test(lines[i + 1] ?? ""))));
}

export function buildDraft(extracted: ExtractedCv, contact: Contact, sourceText: string): ImportDraft {
  const ev = buildEvidence(ProfessionalBaseSchema.parse({}), [sourceText]);
  // Names (company, degree, skill) must be there word for word; prose may be
  // reworded, so only unknown technologies, names and figures count against it.
  const unknownName = (...names: string[]) =>
    names.flatMap((n) => (n.match(/[\p{L}\p{N}+#]+/gu) ?? []).filter((w) =>
      !ev.words.has(w.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase())));
  const unknownProse = (...texts: string[]) => texts.flatMap((t) => unsupportedTerms(t, ev));

  const candidates: Candidate[] = [];
  const add = (
    section: CandidateSection, title: string, detail: string,
    unverified: string[], value: Record<string, unknown>,
  ) => {
    const itemId = id();
    candidates.push({ key: itemId, section, title, detail, unverified: [...new Set(unverified)], value: { ...value, id: itemId } });
  };

  for (const e of extracted.experiences) {
    if (!e.role && !e.company) continue;
    const startDate = checkedDate(e.startDate, ev);
    const endDate = checkedDate(e.endDate, ev) || null;
    // No end date is "current" only if the CV says so. Guessing it turned old
    // jobs into present ones and added years nobody worked.
    const endUnknown = !endDate && !saysCurrent(startDate, sourceText);
    add("experiences", [e.role, e.company].filter(Boolean).join(" — "),
      [[startDate, endDate ?? (startDate && !endUnknown ? "actual" : "")].filter(Boolean).join(" a "),
        endUnknown ? "falta confirmar la fecha de fin" : "", e.summary, ...e.achievements].filter(Boolean).join(" · "),
      [...unknownName(e.role, e.company, ...e.technologies), ...unknownProse(e.summary, ...e.achievements)],
      { ...e, startDate, endDate, ...(endUnknown ? { endUnknown } : {}), tags: [], achievements: e.achievements.map((text) => ({ id: id(), text, tags: [] })) });
  }
  for (const p of extracted.projects) {
    if (!p.name) continue;
    add("projects", p.name, p.description,
      [...unknownName(p.name, ...p.technologies), ...unknownProse(p.description)],
      { ...p, url: "", tags: [] });
  }
  // A detail the CV does not back is dropped; the entry itself stays.
  const written = (value: string) => (unknownName(value).length ? "" : value);

  for (const e of extracted.education) {
    if (!e.institution && !e.degree) continue;
    const status = (Object.keys(STATUS) as (keyof typeof STATUS)[])
      .find((k) => k === e.status && STATUS[k].said.test(sourceText)) ?? "";
    add("education", [e.degree, e.institution].filter(Boolean).join(" — "),
      [e.field, status && STATUS[status].label].filter(Boolean).join(" · "),
      unknownName(e.degree, e.institution, e.field),
      { ...e, status, startDate: checkedDate(e.startDate, ev), endDate: checkedDate(e.endDate, ev) || null, notes: "" });
  }
  for (const c of extracted.courses) {
    if (!c.name) continue;
    add("courses", c.name, [c.provider, c.year].filter(Boolean).join(" · "),
      unknownName(c.name, c.provider), { ...c, year: ev.numbers.has(c.year) ? c.year : "", url: "", tags: [] });
  }
  for (const c of extracted.certifications) {
    if (!c.name) continue;
    add("certifications", c.name, [c.issuer, c.year].filter(Boolean).join(" · "),
      unknownName(c.name, c.issuer),
      { ...c, year: ev.numbers.has(c.year) ? c.year : "", credentialId: "", url: "", tags: [] });
  }
  for (const a of extracted.activities) {
    if (!a.name) continue;
    const year = ev.numbers.has(a.year) ? a.year : "";
    add("activities", a.name, [year, a.detail].filter(Boolean).join(" · "),
      [...unknownName(a.name), ...unknownProse(a.detail)], { ...a, year, url: "" });
  }
  for (const l of extracted.languages) {
    if (!l.name) continue;
    const level = LEVELS.find((v) => v === l.level) ?? "";
    const cefr = CEFR.find((v) => v === l.cefr.toUpperCase() && ev.words.has(v.toLowerCase())) ?? "";
    const certification = written(l.certification);
    add("languages", l.name, [cefr || level || "falta confirmar el nivel", certification].filter(Boolean).join(" · "),
      unknownName(l.name), { name: l.name, level, cefr, certification });
  }
  for (const skill of extracted.skills) {
    if (!skill.name) continue;
    const category = CATEGORIES.find((v) => v === skill.category) ?? "technical";
    const group = written(skill.group);
    add("skills", skill.name, group, unknownName(skill.name), { name: skill.name, category, group, tags: [] });
  }

  return {
    contact,
    headline: unknownProse(extracted.headline).length ? "" : extracted.headline,
    summary: unknownProse(extracted.summary).length ? "" : extracted.summary,
    location: unknownName(extracted.location).length ? "" : extracted.location,
    candidates,
  };
}

/* ---------------------------------- merge --------------------------------- */

/** "ANA PÉREZ" → "Ana Pérez"; a name already in mixed case is left as written. */
const titleCase = (name: string) => {
  const n = name.trim();
  return n === n.toUpperCase()
    ? n.toLowerCase().replace(/(^|[\s'-])(\p{L})/gu, (_m, sep: string, ch: string) => sep + ch.toUpperCase())
    : n;
};

const signature = (item: Record<string, unknown>) =>
  [item.role, item.company, item.name, item.degree, item.institution]
    .filter(Boolean).join("|").toLowerCase();

/** Fields an older base could not hold; a re-import may fill them. */
const FILLABLE = ["group", "cefr", "certification", "status"] as const;

/**
 * Adds, never overwrites: personal fields are filled only when empty, and an
 * entry that is already in the base only gets the details it was missing.
 */
export function mergeImport(
  base: ProfessionalBase, draft: ImportDraft, selected: ReadonlySet<string>,
  opts: {
    replacePersonal?: boolean; photo?: string; photoAsDefault?: boolean;
    /**
     * Whether the CV's headline and summary may fill an empty Base headline or
     * summary. Off when the CV is for one profile only: the Base's text shows in
     * every profile without an override of its own, so filling it there would
     * put this CV's headline in all of them. The chosen profile gets it as an
     * override instead (see applyImport).
     */
    fillHeadlineAndSummary?: boolean;
  } = {},
): ProfessionalBase {
  const next = structuredClone(base);
  const p = next.personal;
  // The person asked for their own contact data to replace what is there
  // (typically the demo's). Only what the CV really has replaces anything.
  if (opts.replacePersonal) {
    if (draft.contact.fullName) p.fullName = titleCase(draft.contact.fullName);
    if (draft.contact.email) p.email = draft.contact.email;
    if (draft.contact.phone) p.phone = draft.contact.phone;
    if (draft.contact.links.length) p.links = draft.contact.links;
    if (draft.headline) p.headline = draft.headline;
    if (draft.summary) p.summary = draft.summary;
    if (draft.location) p.location = draft.location;
  }
  // The photo from the CV joins the bank; it never pushes out one the person already has.
  if (opts.photo && isPhoto(opts.photo)) {
    Object.assign(p, addPhoto(p, opts.photo, "De mi CV"));
    if (opts.photoAsDefault) p.photo = opts.photo;
  }
  p.fullName ||= draft.contact.fullName;
  p.email ||= draft.contact.email;
  p.phone ||= draft.contact.phone;
  p.location ||= draft.location;
  if (opts.fillHeadlineAndSummary ?? true) {
    p.headline ||= draft.headline;
    p.summary ||= draft.summary;
  }
  if (!p.links.length) p.links = draft.contact.links;

  for (const c of draft.candidates) {
    if (!selected.has(c.key)) continue;
    const target = next[c.section] as unknown as Record<string, unknown>[];
    const existing = target.find((item) => signature(item) === signature(c.value));
    if (!existing) target.push(c.value);
    else for (const field of FILLABLE) {
      if (c.value[field] && !existing[field]) existing[field] = c.value[field];
    }
  }
  return ProfessionalBaseSchema.parse(next);
}
