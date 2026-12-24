/**
 * The table everything else is built from: each requirement of the posting, the
 * person's best proof for it, and what that adds up to.
 *
 * It claims little: "cumple" always comes with the line that shows it, and what
 * only the person can know (a licence, a shift) is a question, never a guess.
 */
import type { ApplicationKit, Language, ProfessionalBase, Profile } from "../domain/model";
import { baseLines, LEVEL_RANK, studyDone, type Level, type Line } from "./lines";
import { CEFR, namesOf, strictness, type Requirement } from "./requirements";
import { conceptsIn, provenBy } from "./vocabulary";
import { contentStems, keyStems, plain, says } from "./words";
import { countedJobs, inField, monthsOf, wholeYears } from "./years";

export type Verdict = "cumple" | "no cumple" | "preguntar";

export interface Row {
  req: Requirement;
  verdict: Verdict;
  level: Level;
  /** The person's own line that shows it. */
  proof?: Line;
  /** One plain sentence, for what needs explaining. */
  note: string;
  /** Proven only through a name the AI suggested: ask before using it. */
  suggested?: { term: string; source: string };
}

/** What can leave someone out before anyone reads the CV. */
const GATES = new Set(["años", "idioma", "título", "matrícula", "permiso", "ubicación", "turno"]);
export const isGate = (r: Row) => GATES.has(r.req.area);

/* ---------------------------------- proof --------------------------------- */

const strongest = (lines: Line[]) => [...lines].sort((a, b) => LEVEL_RANK[b.level] - LEVEL_RANK[a.level])[0];

/** The line that best shows one of these names. */
export function proofFor(names: string[], lines: Line[]): Line | undefined {
  return strongest(lines.filter((l) => names.some((n) => says(l.text, n))));
}

/**
 * A longer request ("testing funcional de apps móviles Android e iOS") is met
 * when most of what it names is shown, starting with its first word.
 */
function proofForPhrase(phrase: string, lines: Line[]): Line | undefined {
  const asked = keyStems(phrase);
  if (asked.length < 2) return undefined;
  const concepts = conceptsIn(phrase);
  const shownBy = (s: string): Line[] => {
    const direct = lines.filter((l) => contentStems(l.text).includes(s));
    const viaConcept = concepts.filter((c) => contentStems(c.name).includes(s))
      .flatMap((c) => { const p = proofFor(provenBy(c.concept.key), lines); return p ? [p] : []; });
    return [...direct, ...viaConcept];
  };
  const shown = asked.map(shownBy);
  if (!shown[0].length || shown.filter((x) => x.length).length / asked.length < 0.6) return undefined;
  const count = new Map<Line, number>();
  shown.flat().forEach((l) => count.set(l, (count.get(l) ?? 0) + 1));
  return [...count].sort((a, b) => b[1] - a[1] || LEVEL_RANK[b[0].level] - LEVEL_RANK[a[0].level])[0][0];
}

/* ---------------------------------- gates --------------------------------- */

const OWN_LEVEL: Record<Language["level"], string> = { "": "", basic: "A2", intermediate: "B1", advanced: "B2", fluent: "C1", native: "C2" };
const same = (a: string, b: string) => plain(a) === plain(b);
const ENGLISH_NAMES: Record<string, string> = { english: "ingles", portuguese: "portugues", french: "frances", german: "aleman", italian: "italiano" };
const languageName = (n: string) => ENGLISH_NAMES[plain(n.trim())] ?? plain(n.trim());

export const ownCefr = (l: Language) => l.cefr || OWN_LEVEL[l.level];

function language(req: Requirement, base: ProfessionalBase): Omit<Row, "req"> {
  const name = req.term.split(" ")[0];
  const own = base.languages.find((l) => same(languageName(l.name), languageName(name)));
  if (!own) return { verdict: "no cumple", level: "sin prueba", note: `${name} no está en tu experiencia.` };
  const has = ownCefr(own);
  if (!has) return { verdict: "preguntar", level: "nombrado", note: `Tu ${name.toLowerCase()} no tiene nivel cargado.` };
  if (!req.cefr) return { verdict: "cumple", level: "nombrado", note: `El aviso no dice el nivel; tienes ${has}.` };
  const ok = CEFR.indexOf(has) >= CEFR.indexOf(req.cefr);
  return { verdict: ok ? "cumple" : "no cumple", level: "nombrado", note: `Pide ${req.cefr} y tienes ${has}.` };
}

const UNIVERSITY = /licenciad|licenciatura|ingenier|contador|universitari|\bdegree\b|bachelor/i;

function study(req: Requirement, base: ProfessionalBase): Omit<Row, "req"> {
  const text = req.quote;
  const higher = base.education.filter((e) => !/secundari|bachiller/i.test(`${e.degree} ${e.institution}`));
  if (/secundari|bachiller/i.test(text)) {
    const school = base.education.find((e) => /secundari|bachiller/i.test(e.degree));
    const technical = /t[eé]cnic/i.test(text);
    if (technical && !/t[eé]cnic/i.test(school?.degree ?? "")) return { verdict: "preguntar", level: "sin prueba", note: "Pide secundario técnico: solo tú puedes decirlo." };
    if (school && studyDone(school)) return { verdict: "cumple", level: "nombrado", note: "Secundario completo." };
    if (school) return { verdict: "no cumple", level: "en formación", note: "Tu secundario no figura como terminado." };
    // A tertiary or university study takes a finished secondary school.
    if (higher.some((e) => /tecnicatura|licenciatura|ingenier|universi|contador|profesorado|t[eé]cnic/i.test(`${e.degree} ${e.institution}`))) return { verdict: "cumple", level: "nombrado", note: "Lo supone el estudio superior que tienes cargado." };
    return { verdict: "preguntar", level: "sin prueba", note: "No tienes el secundario cargado." };
  }
  const openToStudents = /estudiante|en curso|cursando|avanzad[oa]s? (?:o|y)|formaci[oó]n en/i.test(text);
  const wantsLicenciatura = /licenciatura|licenciad/i.test(text) && !/\bo\b|\/|\bor\b/i.test(text.replace(/licenciad[oa](?:s)?\/as?/gi, "").split(/\(/)[0]);
  const field = keyStems(text.replace(/t[ií]tulo|formaci[oó]n|estudiantes?|graduad[oa]\/?a?|licenciatura|licenciad[oa]\/?a?|universitari[oa]|matr[ií]cula.*/gi, " "));
  const related = higher.filter((e) => {
    const own = keyStems(`${e.degree} ${e.field}`);
    return field.some((f) => own.includes(f)) && (!wantsLicenciatura || /licenc/i.test(e.degree));
  });
  const done = related.find(studyDone);
  if (done) return { verdict: "cumple", level: "nombrado", note: `${done.degree}, terminado.` };
  const going = related.find((e) => e.status === "in-progress");
  if (going) return openToStudents
    ? { verdict: "cumple", level: "en formación", note: `${going.degree}, en curso, y el aviso acepta estudiantes.` }
    : { verdict: "no cumple", level: "en formación", note: `${going.degree} está en curso y el aviso pide el título.` };
  if (/afines|similares|relacionad|related/i.test(text) && higher.some((e) => studyDone(e) || (openToStudents && e.status === "in-progress"))) {
    return { verdict: "preguntar", level: "nombrado", note: "Acepta carreras afines: decide si la tuya lo es." };
  }
  return { verdict: "no cumple", level: "sin prueba", note: UNIVERSITY.test(text) ? "No figura ese título terminado." : "No figura en tu formación." };
}

function years(req: Requirement, base: ProfessionalBase, profile: Profile, title: string, today: Date): Omit<Row, "req"> {
  const asked = req.variants[0] ?? "";
  // "En puestos similares" means similar to the job in the title.
  const vague = !keyStems(asked).length || /similar|misma posici|la posici[oó]n|el puesto|el rubro/i.test(asked);
  const field = vague ? title : asked;
  const counted = countedJobs(base, profile);
  const jobs = vague && counted.confirmed ? counted.jobs : base.experiences.filter((e) => inField(e, field));
  const have = wholeYears(monthsOf(jobs, today));
  const min = req.min ?? 0;
  const where = vague ? "puestos como este" : "eso";
  const n = (x: number) => `${x} ${x === 1 ? "año" : "años"}`;
  const pending = jobs.length === 0 && base.experiences.some((e) => e.endUnknown);
  return {
    verdict: have >= min ? "cumple" : pending ? "preguntar" : "no cumple",
    level: jobs.length ? "usado" : "sin prueba",
    note: `Pide ${n(min)}; en ${where} sumas ${n(have)}${jobs.length ? ` (${jobs.map((j) => j.role).join(", ")})` : ""}.`,
  };
}

/** Kept in the answer bank, compared here and never sent anywhere. */
function fromBank(kit: ApplicationKit | undefined, id: string, profileId: string): Verdict | null {
  const a = kit?.answers.find((x) => x.id === id);
  const text = plain((a?.byProfile[profileId]?.short || a?.short) ?? "");
  if (!text) return null;
  return /^(si|yes|tengo|puedo)\b/.test(text) ? "cumple" : /^no\b/.test(text) ? "no cumple" : null;
}

/* ---------------------------------- table --------------------------------- */

export interface MatrixInput {
  requirements: Requirement[];
  base: ProfessionalBase;
  profile: Profile;
  kit?: ApplicationKit;
  /** The posting's title, for "puestos similares". */
  title?: string;
  today?: Date;
  /** What the person answered about this posting: see tailor/answersAsProof. */
  extra?: Line[];
}

export function buildMatrix(input: MatrixInput): Row[] {
  const { requirements, base, profile, kit, title = "", today = new Date(), extra = [] } = input;
  const lines = [...baseLines(base), ...extra];
  const bank = (id: string, note: string): Omit<Row, "req"> => {
    const said = fromBank(kit, id, profile.id);
    return said
      ? { verdict: said, level: "nombrado", note: "Según tu banco de respuestas." }
      : { verdict: "preguntar", level: "sin prueba", note };
  };
  return requirements.map((req): Row => {
    switch (req.area) {
      case "idioma": return { req, ...language(req, base) };
      case "título": return { req, ...study(req, base) };
      case "años": return { req, ...years(req, base, profile, title, today) };
      case "turno": return { req, ...bank("shifts", "Solo tú sabes si puedes con ese horario.") };
      case "permiso": return { req, ...bank(/permiso|visa|autoriz/i.test(req.term) ? "permit" : "mobility", "Solo tú puedes decirlo.") };
      case "ubicación": {
        const mine = contentStems(base.personal.location);
        const near = mine.some((s) => s.length > 3 && s !== "buenos" && contentStems(req.quote).includes(s));
        return { req, verdict: near ? "cumple" : "preguntar", level: near ? "nombrado" : "sin prueba", note: near ? "Coincide con tu ubicación." : "No coincide con la ubicación que cargaste, o no la dice igual." };
      }
      case "matrícula": {
        const word = contentStems(req.term)[0];
        const proof = lines.find((l) => contentStems(l.text).includes(word));
        return { req, verdict: proof ? "cumple" : "preguntar", level: proof?.level ?? "sin prueba", proof, note: proof ? "" : "No figura en tu experiencia. Si la tienes, cárgala." };
      }
      case "personal": {
        const proof = proofForPhrase(req.quote, lines);
        return { req, verdict: proof ? "cumple" : "preguntar", level: proof?.level ?? "sin prueba", proof, note: "" };
      }
      default: {
        const proof = proofFor(namesOf(req), lines) ?? proofForPhrase(req.term, lines);
        if (proof) return { req, verdict: proof.level === "en formación" ? "no cumple" : "cumple", level: proof.level, proof, note: proof.level === "en formación" ? "Lo estás aprendiendo: puede ir como «en formación»." : "" };
        // The person wrote this as another name for a skill of theirs. It counts as
        // having it; writing that name in the CV still asks them once (guard.ts).
        const skill = base.skills.find((s) => s.aliases.some((a) => namesOf(req).some((n) => says(a, n))));
        const own = skill && lines.find((l) => l.id === skill.id);
        if (own) return { req, verdict: own.level === "en formación" ? "no cumple" : "cumple", level: own.level, proof: own, note: `Lo anotaste como otro nombre de «${own.text}».` };
        const maybe = (req.suggested ?? []).find((s) => proofFor([s], lines));
        if (maybe) {
          const source = proofFor([maybe], lines)!;
          return { req, verdict: "preguntar", level: "sin prueba", note: "", suggested: { term: req.term, source: source.text } };
        }
        return { req, verdict: "no cumple", level: "sin prueba", note: "" };
      }
    }
  });
}

/** "2 de 2 obligatorios": counted apart, because missing a wish is not missing a must. */
export function tally(rows: Row[]) {
  const counted = rows.filter((r) => r.req.area !== "personal");
  const of = (kinds: string[]) => {
    const group = counted.filter((r) => kinds.includes(r.req.kind));
    return { ok: group.filter((r) => r.verdict === "cumple").length, ask: group.filter((r) => r.verdict === "preguntar").length, total: group.length };
  };
  return { must: of(["excluyente", "obligatorio"]), nice: of(["deseable"]), named: of(["mencionado"]) };
}

const PROOF_WEIGHT: Record<Level, number> = { demostrado: 1, usado: 0.8, nombrado: 0.5, "en formación": 0.2, "sin prueba": 0 };
export const requirementWeight = (r: Requirement) => 1 + strictness(r.kind) * 2;

/** The four to six requirements that decide the order of the CV: strict first, proven first. */
export function keyRows(rows: Row[]): Row[] {
  return rows
    .filter((r) => r.req.area === "habilidad" && r.verdict === "cumple")
    .map((r, i) => ({ r, i, w: requirementWeight(r.req) + PROOF_WEIGHT[r.level] }))
    .sort((a, b) => b.w - a.w || a.i - b.i)
    .slice(0, 6)
    .map((x) => x.r);
}

/** How much of the posting a line answers. Internal: never shown as a score. */
export function lineWeight(text: string, rows: Row[], key: Row[] = keyRows(rows)): number {
  let total = 0;
  for (const r of rows) {
    if ((r.req.area !== "habilidad" && r.req.area !== "personal") || r.verdict !== "cumple") continue;
    const said = namesOf(r.req).some((n) => says(text, n)) || r.proof?.text === text;
    if (said) total += requirementWeight(r.req) * (key.includes(r) ? 2 : 1);
  }
  return total;
}
