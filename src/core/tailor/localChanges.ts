/**
 * Changes the device proposes by itself from the requirement table, without AI
 * and without spending anyone's quota: what goes first, what was left out of
 * this profile and answers the posting, and the headline.
 *
 * They only move or show the person's own words. The headline is the one new
 * text, and it is a fixed sentence: "Objetivo: <puesto>".
 */
import {
  id, type ChangeProposal, type ProfessionalBase, type Profile, type ResumeSnapshot, type SnapshotItem,
} from "../domain/model";
import { baseLines } from "../match/lines";
import { keyRows, lineWeight, type Row } from "../match/matrix";
import { namesOf } from "../match/requirements";
import { contentStems, keyStems, plain, says, stem } from "../match/words";
import type { ItemCatalog } from "./proposals";
import { checkText, guardContext } from "./guard";

const make = (p: Partial<ChangeProposal> & Pick<ChangeProposal, "kind" | "section" | "description">): ChangeProposal => ({
  id: id(), itemId: "", reason: "", before: "", after: "", orderedList: [], warnings: [], status: "pending", ...p,
});

/** Heaviest first; ties keep the person's order. */
function ranked<T>(items: T[], weight: (x: T) => number): T[] {
  return items.map((x, i) => ({ x, i, w: weight(x) })).sort((a, b) => b.w - a.w || a.i - b.i).map((e) => e.x);
}
const changed = (a: string[], b: string[]) => a.some((x, i) => x !== b[i]);

const itemText = (i: SnapshotItem) => [i.title, i.body, ...i.bullets, i.meta].join("\n");
export const snapshotText = (s: ResumeSnapshot) =>
  [s.headline, ...s.sections.flatMap((x) => [...x.inline, ...x.items.map(itemText)])].join("\n");

/* --------------------------------- headline ------------------------------- */

/** Jobs that take a degree or a licence: naming one as a goal could read as having it. */
const REGULATED = /enfermer|m[eé]dic[oa]\b|abogad|contador|arquitect|psic[oó]log|ingenier|farmac|kinesi|odont|escriban|licenciad|matriculad|docente|profesor/i;
const LEVEL = /\b(?:semi[ -]?senior|senior|junior|ssr|sr|jr|trainee|lead|tier \d|nivel \d|l[123])\b\.?/gi;

const ACRONYM = /^(?:soc|noc|qa|it|ti|sql|sap|uti|uci|rrhh|hr|ux|ui|bi|erp|crm|iam|siem|pc)$/i;

/** "Analista SOC JR - Remoto (Plazo fijo)" → "Analista SOC". */
export function cleanTitle(title: string): string {
  const name = title.replace(/\([^)]*\)?/g, " ").split(/\s[-–|·]\s|\s*\|\s*|\s(?:zona|para importante|en)\s/i)[0].replace(LEVEL, " ")
    .replace(/[\s,/-]+$/, "").replace(/\s+/g, " ").trim();
  // Shouted titles are common; a CV headline is not shouted. Acronyms stay.
  return /\p{Ll}/u.test(name) || name.length < 6 ? name
    : name.toLowerCase().replace(/\p{L}+/gu, (w, at: number) => (ACRONYM.test(w) ? w.toUpperCase() : at ? w : w.charAt(0).toUpperCase() + w.slice(1)));
}

/**
 * The posting's job name goes in the headline because recruiters search by it.
 * If the person has held that job, their own role is used. If not, it always
 * carries the word "Objetivo", so it cannot be read as a job they had.
 */
export function headlineFor(title: string, current: string, base: ProfessionalBase, language: "es" | "en"): { after: string; reason: string } | null {
  // "Enfermeros/as" names many people, not what one person is looking for.
  if (/\/(?:as|os)\b/i.test(title)) return null;
  // "Operario/a": in the form the person already uses for themselves.
  const mine = [current, ...base.experiences.map((e) => e.role)].join(" ").match(/\p{L}+/gu) ?? [];
  const target = cleanTitle(title).replace(/(\p{L}+)\/[ao]\b/giu, (whole, word: string) =>
    mine.find((m) => stem(m) === stem(word))?.toLowerCase().replace(/^\p{Ll}/u, (c) => (/^\p{Lu}/u.test(word) ? c.toUpperCase() : c)) ?? whole);
  const asked = keyStems(target);
  if (!asked.length || target.length > 60) return null;
  const covers = (text: string) => { const own = contentStems(text); return asked.every((s) => own.includes(s)); };
  if (covers(current)) return null;
  const held = base.experiences.find((e) => covers(e.role));
  if (held) return { after: [held.role, current].filter(Boolean).join(" · "), reason: "Es un puesto que ya tuviste y es el que busca el aviso." };
  const regulated = REGULATED.exec(target);
  if (regulated && !baseLines(base).some((l) => l.level !== "en formación" && contentStems(l.text).some((s) => plain(regulated[0]).startsWith(s.slice(0, 6))))) return null;
  const label = language === "en" ? "Target role" : "Objetivo";
  const rest = current.replace(/^(?:Objetivo|Target role):[^·]*·?\s*/i, "");
  return { after: [`${label}: ${target}`, rest].filter(Boolean).join(" · "), reason: "Quien busca por puesto te encuentra, y queda claro que es lo que buscas, no un cargo que tuviste." };
}

/* --------------------------------- changes -------------------------------- */

export function localChanges(input: {
  snapshot: ResumeSnapshot; rows: Row[]; base: ProfessionalBase; profile: Profile; catalog: ItemCatalog; title: string;
}): ChangeProposal[] {
  const { snapshot, rows, base, profile, catalog, title } = input;
  const out: ChangeProposal[] = [];
  const key = keyRows(rows);
  // The job's own name decides between lines that answer no listed requirement:
  // an "Operario de autoelevador" posting may never list the forklift again.
  const job = keyStems(cleanTitle(title));
  const weight = (text: string) => lineWeight(text, rows, key) + (contentStems(text).some((s) => job.includes(s)) ? 0.9 : 0);
  const reason = key.length ? `Lo que más pide el aviso: ${key.map((r) => r.req.term).join(", ")}.` : "Responde al puesto que nombra el aviso.";

  const headline = headlineFor(title, snapshot.headline, base, snapshot.language);
  // Checked like any other text: a title may carry a licence or a level.
  if (headline && !checkText(headline.after.replace(/^[^:]+:[^·]*·?/, ""), guardContext(base, profile)).blocked.length) {
    out.push(make({ kind: "set-headline", section: "summary", description: "Titular con el puesto del aviso", before: snapshot.headline, ...headline }));
  }

  if (key.length || job.length) {
    const skills = snapshot.sections.find((s) => s.sectionId === "skills");
    if (skills && skills.inline.length > 1) {
      const next = ranked(skills.inline, weight);
      if (changed(skills.inline, next)) out.push(make({ kind: "reorder-skills", section: "skills", description: "Habilidades: primero las que pide el aviso", reason, orderedList: next }));
    }
    for (const s of snapshot.sections) {
      if (s.sectionId !== "experience" && s.sectionId !== "projects") continue;
      for (const item of s.items) {
        const next = ranked(item.bullets, weight);
        if (changed(item.bullets, next)) out.push(make({
          kind: "reorder-bullets", section: s.sectionId, itemId: item.id,
          description: `${item.title}: primero los logros que responden al aviso`, reason, orderedList: next,
        }));
      }
      // Jobs stay in date order: that is how recruiters and parsers read them.
      if (s.sectionId === "projects" && s.items.length > 1) {
        const next = ranked(s.items, (i) => weight(itemText(i)));
        if (changed(s.items.map((i) => i.id), next.map((i) => i.id))) out.push(make({
          kind: "reorder-items", section: "projects", description: "Proyectos: primero los que responden al aviso", reason, orderedList: next.map((i) => i.id),
        }));
      }
    }
  }

  // What this profile leaves out and the posting asks for. Leaving it out was
  // the person's choice, so bringing it back is always their decision.
  const shown = snapshotText(snapshot);
  const offered = new Set<string>();
  for (const row of rows) {
    if (row.req.area !== "habilidad" || row.verdict !== "cumple" || row.req.kind === "mencionado") continue;
    const names = namesOf(row.req);
    if (names.some((n) => says(shown, n))) continue;
    const hidden = (itemId: string) => profile.overrides.some((o) => o.itemId === itemId && !o.include);
    const skill = base.skills.find((s) => hidden(s.id) && !s.learning && names.some((n) => says(s.name, n)));
    const job = base.experiences.find((e) => e.achievements.some((a) => hidden(a.id) && names.some((n) => says(a.text, n))));
    const bullet = job?.achievements.find((a) => hidden(a.id) && names.some((n) => says(a.text, n)));
    const item = [...catalog.entries()].find(([itemId, c]) => hidden(itemId) && names.some((n) => says(itemText(c.item), n)));
    const pick = bullet && job && !hidden(job.id)
      ? make({ kind: "include-bullet", section: "experience", itemId: job.id, after: bullet.text, description: `Sumar este logro de ${job.role}` })
      : skill ? make({ kind: "include-skill", section: "skills", itemId: skill.id, after: skill.name, description: `Sumar «${skill.name}» a tus habilidades` })
      : item ? make({ kind: "include-item", section: item[1].sectionId, itemId: item[0], description: `Sumar «${item[1].item.title}»` })
      : null;
    if (!pick || offered.has(pick.itemId + pick.after)) continue;
    offered.add(pick.itemId + pick.after);
    out.push({ ...pick, reason: `El aviso pide ${row.req.term} y este perfil no lo muestra.`, answers: [row.req.term] });
  }
  return out;
}
