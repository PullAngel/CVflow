/**
 * The person's own material, line by line, each with where it comes from. Every
 * claim the app makes for someone points at one of these.
 */
import type { ProfessionalBase, SectionId } from "../domain/model";

/** How strong a line is as proof. Ordered: see LEVEL_RANK. */
export type Level = "demostrado" | "usado" | "nombrado" | "en formación" | "sin prueba";
export const LEVEL_RANK: Record<Level, number> = { demostrado: 4, usado: 3, nombrado: 2, "en formación": 1, "sin prueba": 0 };

export interface Line { id: string; itemId: string; section: SectionId; text: string; level: Level }

export const studyDone = (e: ProfessionalBase["education"][number]) =>
  e.status === "completed" || (e.status === "" && Boolean(e.endDate));

export function baseLines(base: ProfessionalBase): Line[] {
  const out: Line[] = [];
  const add = (id: string, itemId: string, section: SectionId, text: string, level: Level) => {
    if (text.trim()) out.push({ id, itemId, section, text: text.trim(), level });
  };
  for (const e of base.experiences) {
    add(`${e.id}:rol`, e.id, "experience", e.role, "usado");
    add(`${e.id}:resumen`, e.id, "experience", e.summary, "usado");
    for (const a of e.achievements) add(a.id, e.id, "experience", a.text, "demostrado");
    for (const t of e.technologies) add(`${e.id}:${t}`, e.id, "experience", t, "usado");
  }
  for (const p of base.projects) {
    add(p.id, p.id, "projects", [p.name, p.role].filter(Boolean).join(" "), "usado");
    add(`${p.id}:descripcion`, p.id, "projects", p.description, "demostrado");
    for (const t of p.technologies) add(`${p.id}:${t}`, p.id, "projects", t, "usado");
  }
  for (const s of base.skills) add(s.id, s.id, "skills", s.name, s.learning ? "en formación" : "nombrado");
  for (const e of base.education) {
    add(e.id, e.id, "education", [e.degree, e.field].filter(Boolean).join(" "), studyDone(e) ? "nombrado" : "en formación");
  }
  for (const x of base.courses) add(x.id, x.id, "courses", x.name, "nombrado");
  for (const x of base.certifications) add(x.id, x.id, "certifications", [x.name, x.issuer].filter(Boolean).join(" "), "nombrado");
  for (const x of base.activities) add(x.id, x.id, "activities", [x.name, x.detail].filter(Boolean).join(" "), "usado");
  for (const l of base.languages) add(l.id, l.id, "languages", l.name, "nombrado");
  add("personal:titular", "summary", "summary", base.personal.headline, "nombrado");
  add("personal:resumen", "summary", "summary", base.personal.summary, "nombrado");
  // What the person confirmed stands only while the line they were looking at
  // is still theirs: rewriting or deleting it takes the confirmation with it.
  const live = new Set(out.map((l) => l.text));
  for (const q of base.equivalences ?? []) {
    const own = out.find((l) => l.text === q.source.trim());
    if (live.has(q.source.trim()) && own) add(`eq:${q.id}`, own.itemId, own.section, q.term, own.level);
  }
  return out;
}
