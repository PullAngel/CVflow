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
  education: arr(z.object({ institution: s, degree: s, field: s, startDate: s, endDate: s })),
  courses: arr(z.object({ name: s, provider: s, year: s })),
  certifications: arr(z.object({ name: s, issuer: s, year: s })),
  languages: arr(z.object({ name: s, level: s })),
  skills: arr(z.object({ name: s, category: s })),
});
export type ExtractedCv = z.infer<typeof ExtractedCvSchema>;

/* ------------------------------- candidates ------------------------------- */

export type CandidateSection =
  | "experiences" | "projects" | "education" | "courses" | "certifications" | "languages" | "skills";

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

/** A date survives only if its year is really written in the CV. */
function checkedDate(value: string, ev: Evidence): string {
  const match = /^((?:19|20)\d{2})(?:-(0[1-9]|1[0-2]))?$/.exec(value);
  return match && ev.numbers.has(match[1]) ? value : "";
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
    add("experiences", [e.role, e.company].filter(Boolean).join(" — "),
      [[startDate, endDate ?? (startDate ? "actual" : "")].filter(Boolean).join(" a "), e.summary, ...e.achievements].filter(Boolean).join(" · "),
      [...unknownName(e.role, e.company, ...e.technologies), ...unknownProse(e.summary, ...e.achievements)],
      { ...e, startDate, endDate, tags: [], achievements: e.achievements.map((text) => ({ id: id(), text, tags: [] })) });
  }
  for (const p of extracted.projects) {
    if (!p.name) continue;
    add("projects", p.name, p.description,
      [...unknownName(p.name, ...p.technologies), ...unknownProse(p.description)],
      { ...p, url: "", tags: [] });
  }
  for (const e of extracted.education) {
    if (!e.institution && !e.degree) continue;
    add("education", [e.degree, e.institution].filter(Boolean).join(" — "), e.field,
      unknownName(e.degree, e.institution, e.field),
      { ...e, startDate: checkedDate(e.startDate, ev), endDate: checkedDate(e.endDate, ev) || null, notes: "" });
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
  for (const l of extracted.languages) {
    if (!l.name) continue;
    const level = LEVELS.find((v) => v === l.level) ?? "intermediate";
    add("languages", l.name, level, unknownName(l.name), { name: l.name, level });
  }
  for (const skill of extracted.skills) {
    if (!skill.name) continue;
    const category = CATEGORIES.find((v) => v === skill.category) ?? "technical";
    add("skills", skill.name, "", unknownName(skill.name), { name: skill.name, category, tags: [] });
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

const signature = (item: Record<string, unknown>) =>
  [item.role, item.company, item.name, item.degree, item.institution]
    .filter(Boolean).join("|").toLowerCase();

/**
 * Adds, never overwrites: personal fields are filled only when empty and an
 * entry that is already in the base is skipped.
 */
export function mergeImport(
  base: ProfessionalBase, draft: ImportDraft, selected: ReadonlySet<string>,
): ProfessionalBase {
  const next = structuredClone(base);
  const p = next.personal;
  p.fullName ||= draft.contact.fullName;
  p.email ||= draft.contact.email;
  p.phone ||= draft.contact.phone;
  p.location ||= draft.location;
  p.headline ||= draft.headline;
  p.summary ||= draft.summary;
  if (!p.links.length) p.links = draft.contact.links;

  for (const c of draft.candidates) {
    if (!selected.has(c.key)) continue;
    const target = next[c.section] as unknown as Record<string, unknown>[];
    if (target.some((item) => signature(item) === signature(c.value))) continue;
    target.push(c.value);
  }
  return ProfessionalBaseSchema.parse(next);
}
