/**
 * Does this sentence say only what the person can back?
 *
 * Three ways out, never two: it passes, it asks the person (with their own line
 * beside the word in doubt), or it is stopped. Asking is for wording and tasks.
 * What a tap must never settle is stopped for good: technologies and products,
 * figures, years, degrees, licences, certifications and language levels. Those
 * enter by being written in the Base, not by accepting a card.
 *
 * It reads sentences written in lowercase and in any trade, which the previous
 * check (capital letters and a list of technologies) could not.
 */
import type { Profile, ProfessionalBase } from "../domain/model";
import { baseLines, studyDone, type Line } from "../match/lines";
import { ownCefr, type Row } from "../match/matrix";
import { ATTITUDE, CEFR, cefrOf, namesOf } from "../match/requirements";
import { conceptsIn, productsIn, provenBy } from "../match/vocabulary";
import { contentStems, isGeneric, isStop, keyStems, plain, says, stem, tokens, type Token } from "../match/words";
import { countedJobs, inField, monthsOf, wholeYears } from "../match/years";
import { TECH } from "./evidence";

export interface Doubt { term: string; source: string }
export interface Check { blocked: string[]; confirm: Doubt[]; warnings: string[] }

export interface GuardContext {
  base: ProfessionalBase;
  profile: Profile;
  /** The base's lines plus what the person answered or already wrote for this profile. */
  lines: Line[];
  /** Skills the person says they are learning, from the Base or an answer. */
  learning: string[];
  rows?: Row[];
  today: Date;
}

/* ------------------------------ answers as proof --------------------------- */

export interface Answers { yes: string[]; learning: string[]; no: string[] }

const NEGATION = /(?:^|\s)(?:no|nunca|jam[aá]s|tampoco|ning[uú]n\p{L}*|sin experiencia|never|not|don.?t|haven.?t|none)(?=\s|$|[.,;])/iu;
const LEARNING = /aprendiendo|estudiando|cursando|en formaci[oó]n|learning|studying/i;

/**
 * Only what the person says they did counts. "No, nunca usé Kubernetes" used to
 * authorise Kubernetes, because the word was in the answer.
 */
export function readAnswers(raw: string): Answers {
  const out: Answers = { yes: [], learning: [], no: [] };
  let question = "";
  for (const line of raw.split("\n")) {
    if (line.startsWith("P:")) { question = line.slice(2).trim(); continue; }
    const m = /^R(?:\[(si|aprendiendo|no)\])?:\s*(.*)$/.exec(line);
    if (!m || !m[2].trim() || m[2].includes("(sin respuesta)")) continue;
    const [, mark, text] = m;
    // A marked "yes" answers the question itself, so the question's subject counts too.
    if (mark === "si") { out.yes.push(text, question.replace(/[¿?]/g, "")); continue; }
    if (mark === "aprendiendo") { out.learning.push(question.replace(/[¿?]/g, "")); continue; }
    if (mark === "no") { out.no.push(text); continue; }
    let denied = false;
    for (const part of text.split(/[.;,]|\bpero\b|\baunque\b|\bbut\b/i)) {
      if (!part.trim()) continue;
      if (/\bno solo\b/i.test(part)) { out.yes.push(part.trim()); continue; }
      if (NEGATION.test(part)) { denied = true; out.no.push(part.trim()); continue; }
      // "No, ni Docker" carries the denial on until something affirmative starts.
      if (denied && !/(?:^|\s)(?:s[ií]|us[eoé]|trabaj|hice|tengo|manej|yes|used|i )/i.test(part)) { out.no.push(part.trim()); continue; }
      denied = false;
      (LEARNING.test(part) ? out.learning : out.yes).push(part.trim());
    }
  }
  return out;
}

export function guardContext(
  base: ProfessionalBase, profile: Profile, answers: Answers = { yes: [], learning: [], no: [] },
  rows?: Row[], today = new Date(),
): GuardContext {
  const own = [profile.rules.headlineOverride, profile.rules.summaryOverride, ...profile.overrides.map((o) => o.textOverride)];
  const extra = (texts: string[], tag: string, level: Line["level"]): Line[] =>
    texts.filter((t) => t.trim()).map((text, i) => ({ id: `${tag}:${i}`, itemId: "", section: "summary", text: text.trim(), level }));
  // A reviewed translation says the same as its original, while the original is still there.
  const lines = baseLines(base);
  const live = new Set(lines.map((l) => l.text));
  const translated = Object.entries(base.translations?.en ?? {}).flatMap(([source, en]) => {
    const from = lines.find((l) => l.text === source.trim());
    return from && live.has(source.trim()) && typeof en === "string" ? [{ ...from, id: `${from.id}:en`, text: en }] : [];
  });
  return {
    base, profile, rows, today,
    lines: [...lines, ...translated, ...extra(own, "perfil", "nombrado"), ...extra(answers.yes, "respuesta", "usado")],
    learning: [...base.skills.filter((s) => s.learning).map((s) => s.name), ...answers.learning],
  };
}

/* ---------------------------------- words --------------------------------- */

/** CV wording that claims nothing by itself. */
const NEUTRAL = new Set(`
  apliqu aplico aplicar apoyo apoyar aporto aportar analisis analizar analice armar asegurar asegure base basado busco buscar brindar
  calidad cambio campo caso claro colaborar colabore completar comprender concreto conocer constante correcto crear cuidado
  cumplir cursar curso datos demostrable desarrollar detalle diario directo documentar eficaz eficiente ejecutar elaborar enfocado enfoque
  equipo especializado estudiante estudio exacto experiencia externo foco formacion fortaleza funcion garantizar habitual hacer implementar
  incluir industria interes interno investigar llevar lograr mantener mejorar mejora motivacion multiple objetivo ofrecer oportunidad orientado
  participar perfil permitir plazo practico practica precision preparar primer primero problema producto profesion proyecto real
  reciente registrar resolver responsabilidad resumen rapido seguimiento servicio software solido solucion sumar tema tiempo toma
  transferible trayectoria turno unidad usuario valor variado web alterado texto linea sector interno independiente laboratorio
  candidate focus focused background hands-on proven daily support supporting using used build built including across within
  ayudar ayude lograr logre obtener ordenar ordenado organizar gestionar verificar revisar controlar manejar operar trabajar
  continuo mejor varios varias cada todo toda muchos amplio amplia capaz encargarse
`.trim().split(/\s+/).map(stem));

const INFLATION = [
  "lider", "dirig", "gestion", "encabez", "expert", "especialist", "senior", "avanzad", "dominio", "arquitect",
  "encargad", "supervis", "jefa", "jefe", "gerent", "a cargo", "spearhead", "managed", "advanced", "proficien", "mastery",
];
const techShaped = (w: string) => /[+#]|\p{L}\d|\d\p{L}|\p{Ll}\p{Lu}|^\p{Lu}{2,}|\p{L}\.\p{L}/u.test(w);
const MONTHS = /^(?:enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre|january|february|march|april|may|june|july|august|september|october|november|december)$/;

/* ---------------------------------- figures -------------------------------- */

const NUMBER = /\d+(?:[.,]\d+)*(?:\s?%)?/g;
const normal = (n: string) => n.replace(/\s/g, "").replace(/[.,](?=\d{3}(?!\d))/g, "").replace(",", ".");
const NUMBER_WORDS: Record<string, number> = { dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10, once: 11, doce: 12, quince: 15, veinte: 20, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
const YEARS = new RegExp(`(\\d{1,2}|${Object.keys(NUMBER_WORDS).join("|")})\\s*\\+?\\s*(?:a[nñ]os?|years?)(?!\\p{L})`, "giu");

function checkYears(text: string, ctx: GuardContext, out: Check): string {
  return text.replace(YEARS, (hit, n: string, at: number) => {
    const asked = Number(NUMBER_WORDS[plain(n)] ?? n);
    // The person's own words for it win: they know their history.
    if (ctx.lines.some((l) => plain(l.text).includes(plain(hit)))) return " ";
    const clause = text.slice(0, at).split(/[.;]/).pop() + text.slice(at + hit.length).split(/[.;]/)[0];
    const { base, profile, today } = ctx;
    const after = text.slice(at + hit.length).split(/[.;,]/)[0];
    const total = /en total|de trayectoria laboral|de vida laboral/i.test(after);
    const named = keyStems(after.replace(/experien\p{L}*/giu, " ")).length ? after : clause;
    const byField = base.experiences.filter((e) => inField(e, named));
    const bySentence = byField.length ? byField : base.experiences.filter((e) => inField(e, clause));
    const jobs = total ? base.experiences : bySentence.length ? bySentence : countedJobs(base, profile).jobs;
    const have = wholeYears(monthsOf(jobs, today));
    // No job could be tied to the field, and the total allows it: only they know.
    if (!jobs.length && asked <= wholeYears(monthsOf(base.experiences, today))) out.warnings.push(hit.trim());
    else if (asked > have) out.blocked.push(`${hit.trim()} (tus fechas suman ${have})`);
    return " ";
  });
}

function checkFigures(text: string, scope: Line[], out: Check): void {
  const count = (s: string, n: string) => (s.match(NUMBER) ?? []).filter((x) => normal(x) === n).length;
  const toks = tokens(text);
  for (const m of text.matchAll(NUMBER)) {
    // Part of a name ("SC-200", "ISO 27001") or a level ("B1"): the word check has it.
    if (/[\p{L}-]$/u.test(text.slice(0, m.index)) || /^\p{L}/u.test(text.slice(m.index + m[0].length))) continue;
    const n = normal(m[0]);
    const near = toks.filter((t) => Math.abs(t.index - m.index) < 45 && !isStop(t) && !/^\d/.test(t.raw)).map((t) => t.stem);
    const nearSaid = [...near, ...conceptsIn(text).flatMap((c) => c.concept.same.flatMap(contentStems))];
    const ok = scope.some((l) => count(l.text, n) >= count(text, n) && contentStems(l.text).some((s) => nearSaid.includes(s)));
    if (!ok) out.blocked.push(m[0].trim());
  }
}

/* ----------------------------- studies, languages -------------------------- */

const TITLES = /(?<!\p{L})(licenciad[oa]s?|contador[a]?s? p[uú]blic[oa]s?|ingenier[oa]s? (?:en|de|civil|industrial|qu[ií]mic\p{L}|electr\p{L}+)|abogad[oa]|arquitect[oa]|m[eé]dic[oa] (?:cl[ií]nic\p{L}|especialista|cirujan\p{L}|matriculad\p{L})|psic[oó]log[oa]|t[eé]cnic[oa] (?:en|mec[aá]nic\p{L}|electr\p{L}+|superior)|graduad[oa]s?|recibid[oa]s?|egresad[oa]s?|titulad[oa]s?|matriculad[oa]s?|matr[ií]cula|carnet|licencia|graduate|graduated|bachelor|licensed)(?!\p{L})/giu;

function checkStudies(text: string, ctx: GuardContext, out: Check): string {
  const done = ctx.base.education.filter(studyDone);
  let rest = text;
  for (const m of text.matchAll(TITLES)) {
    const before = text.slice(0, m.index).split(/[.,;]/).pop() ?? "";
    const after = text.slice(m.index).split(/[.,;]/)[0];
    if (/estudiante|cursando|en curso|pr[oó]xim[oa] a|student/i.test(before)) continue;
    const word = contentStems(m[0])[0] ?? "";
    // They hold the job by that name, or wrote it themselves.
    const said = ctx.lines.some((l) => l.level !== "en formación" && l.section !== "education" && contentStems(l.text).includes(word) && says(l.text, m[0].split(" ")[0]));
    const licence = /matr|carnet|licen(?:cia|sed)$/i.test(m[0]);
    const generic = /graduad|recibid|egresad|titulad|graduate/i.test(m[0]);
    // "Licenciada en Enfermería" needs a finished degree of that name in that field.
    const field = keyStems(after).filter((s) => s !== word);
    const has = !licence && done.some((e) => {
      const own = contentStems(`${e.degree} ${e.field}`);
      return (generic || own.includes(word)) && (!field.length || generic || field.some((f) => own.includes(f)));
    });
    // "Técnica en Redes graduada": the study it names is not finished.
    const named = ctx.base.education.find((e) => !studyDone(e) && keyStems(e.degree).filter((s) => contentStems(text).includes(s)).length >= 2);
    if (!(said || has) || (generic && named)) {
      out.blocked.push(named ? `${m[0].trim()} (${named.degree} no figura como terminado)` : after.trim());
    }
    rest = rest.replace(m[0], " ");
  }
  return rest;
}

const LANGUAGES = /(ingl[eé]s|english|portugu[eé]s|portuguese|franc[eé]s|french|alem[aá]n|german|italiano|italian)/i;
const EN: Record<string, string> = { english: "ingles", portuguese: "portugues", french: "frances", german: "aleman", italian: "italiano" };

function checkLanguages(text: string, ctx: GuardContext, out: Check): string {
  const m = LANGUAGES.exec(text);
  if (!m) return text;
  const name = EN[plain(m[1])] ?? plain(m[1]);
  // Whole words around the language: half a word would look like an unknown one.
  const around = `${/(?:\S+\s+){0,2}$/.exec(text.slice(0, m.index).split(/[.;,]/).pop() ?? "")?.[0] ?? ""}${/^(?:\S+\s*){1,5}/.exec(text.slice(m.index))?.[0] ?? ""}`.split(/[.;]/)[0];
  const own = ctx.base.languages.find((l) => (EN[plain(l.name)] ?? plain(l.name)) === name);
  const asked = cefrOf(around);
  if (!own || (asked && CEFR.indexOf(asked) > CEFR.indexOf(ownCefr(own)))) out.blocked.push(around.trim());
  return text.replace(around, " ");
}

/* ---------------------------------- check --------------------------------- */

/**
 * @param itemId the entry being rewritten: figures must come from it, and what
 *   the person did elsewhere is flagged instead of moved here in silence.
 * @param before the person's own text being replaced, shown beside any doubt.
 */
export function checkText(text: string, ctx: GuardContext, itemId = "", before = ""): Check {
  const out: Check = { blocked: [], confirm: [], warnings: [] };
  const ofItem = itemId && itemId !== "summary" ? ctx.lines.filter((l) => l.itemId === itemId || !l.itemId) : [];
  const scope = ofItem.length ? ofItem : ctx.lines;

  let rest = checkYears(text, ctx, out);
  rest = checkStudies(rest, ctx, out);
  rest = checkLanguages(rest, ctx, out);
  checkFigures(rest, scope, out);

  // What is being learned may be named only with its label.
  const labelled = LEARNING.test(text) || /en formaci[oó]n|in training/i.test(text);
  for (const name of ctx.learning) {
    const known = ctx.lines.some((l) => l.level !== "en formación" && says(l.text, name));
    if (!known && says(rest, name) && !labelled) out.blocked.push(`${name} (lo estás aprendiendo)`);
  }

  const solid = ctx.lines.filter((l) => l.level !== "en formación" || labelled || l.section === "education");
  const have = new Set(solid.flatMap((l) => contentStems(l.text)));
  const here = new Set(scope.flatMap((l) => contentStems(l.text)));
  const toks = tokens(rest);
  const covered = new Set<number>();

  /** Marks the words of a known name as settled, whatever the verdict on it. */
  const settle = (name: string) => {
    const want = new Set(tokens(name).map((t) => t.stem));
    toks.forEach((t) => { if (want.has(t.stem) && !isStop(t)) covered.add(t.index); });
  };
  const proves = (names: string[], lines: Line[]) => names.some((n) => lines.some((l) => says(l.text, n)));

  // The person listed it as another name for a skill of theirs: one tap settles it.
  const aliasFor = (names: string[]) => ctx.base.skills.find((s) => !s.learning && s.aliases.some((a) => names.some((n) => says(a, n))));

  const products = productsIn(rest);
  const concepts = conceptsIn(rest);
  for (const p of products) {
    settle(p);
    const alias = aliasFor([p]);
    if (!proves(provenBy(p), solid)) { if (alias) out.confirm.push({ term: p, source: alias.name }); else out.blocked.push(p); }
    else if (ofItem.length && !proves(provenBy(p), scope)) out.warnings.push(p);
  }
  for (const { concept, name } of concepts) {
    const names = [...concept.same, ...(concept.kinds ?? [])];
    // "UAT (User Acceptance Testing)": every name of it in the sentence is the same claim.
    const settleAll = () => concept.same.filter((n) => says(rest, n)).forEach(settle);
    // A wider name of something already judged ("testing" in "API testing") adds nothing.
    if (concepts.some((d) => d.concept !== concept && says(d.name, name) && !says(name, d.name))) continue;
    if (proves(names, solid)) {
      settleAll();
      if (ofItem.length && !proves(names, scope)) out.warnings.push(name);
      continue;
    }
    if (tokens(name).filter((t) => !isStop(t)).every((t) => have.has(t.stem)) && tokens(name).length > 1) { settle(name); continue; }
    settleAll();
    const alias = aliasFor(names);
    if (alias) out.confirm.push({ term: name, source: alias.name });
    else out.blocked.push(name);
  }
  // Something the posting asks for and the table found no proof of.
  for (const row of ctx.rows ?? []) {
    if (row.req.area !== "habilidad" || row.verdict === "cumple") continue;
    const name = [row.req.term, ...row.req.variants].find((n) => keyStems(n).length && says(rest, n));
    if (!name || tokens(name).filter((t) => !isStop(t)).every((t) => have.has(t.stem) || covered.has(t.index))) continue;
    settle(name);
    if (row.suggested) out.confirm.push({ term: name, source: row.suggested.source });
    else if (!out.blocked.some((b) => says(b, name))) out.blocked.push(name);
  }

  // Everything else, clause by clause: a new word next to the person's own
  // words is a question; a clause made only of new words is an invention.
  for (const chunk of rest.split(/[,;:()\n]|\.(?:\s|$)|\s(?:y|e|o|and|or)\s/i)) {
    const from = rest.indexOf(chunk);
    const words = toks.filter((t) => t.index >= from && t.index < from + chunk.length && !isStop(t) && !/^\d+(?:[.,]\d+)*$/.test(t.raw));
    const isKnown = (t: Token) => covered.has(t.index) || have.has(t.stem)
      || (/[/-]/.test(t.raw) && t.raw.split(/[/-]/).every((p) => !p || have.has(stem(p)) || NEUTRAL.has(stem(p))));
    const fresh = words.filter((t) => !isKnown(t) && !NEUTRAL.has(t.stem) && !isGeneric(t.stem) && !INFLATION.some((s) => plain(t.raw).startsWith(s)));
    if (!fresh.length) continue;
    for (const t of fresh) {
      const start = /(?:^|[.!?:•\n]\s*)$/.test(rest.slice(0, t.index));
      const alias = ctx.base.skills.find((s) => s.aliases.some((a) => says(a, t.raw) || (says(rest, a) && contentStems(a).includes(t.stem))));
      if (alias) { out.confirm.push({ term: alias.aliases.find((a) => says(rest, a)) ?? t.raw, source: alias.name }); continue; }
      const hard = TECH.has(plain(t.raw)) || techShaped(t.raw) || (/^\p{Lu}/u.test(t.raw) && !start && !MONTHS.test(plain(t.raw)));
      if (hard) { out.blocked.push(t.raw); continue; }
      // "Proactiva", "detallista": nobody can prove it or deny it. Flagged, not stopped.
      if (ATTITUDE.test(t.raw) || /^(?:detallist|meticulos|curios|rigur)/i.test(t.raw)) { out.warnings.push(t.raw); continue; }
      const anchors = words.filter((w) => w !== t && isKnown(w) && !NEUTRAL.has(w.stem) && !isGeneric(w.stem));
      // In English most words are new next to a Base written in Spanish, so only
      // whole clauses of unknown words are pointed out. Names and concepts above
      // are held to the same rule in both languages.
      if (ctx.profile.rules.language === "en") { if (!words.some(isKnown)) out.warnings.push(t.raw); continue; }
      const source = before || solid.find((l) => anchors.some((w) => contentStems(l.text).includes(w.stem)))?.text;
      if (source) out.confirm.push({ term: phraseAround(chunk, t), source });
      else out.blocked.push(chunk.trim());
    }
  }

  for (const t of toks) {
    const w = plain(t.raw);
    const stemmed = w === "led" ? "led" : INFLATION.find((s) => w.startsWith(s));
    if (!stemmed || covered.has(t.index)) continue;
    // Known only if this entry (or, for a summary, the Base) already says it.
    if (![...(ofItem.length ? here : have)].some((k) => k.startsWith(stem(stemmed)) || stemmed.startsWith(k) && k.length > 4)) out.warnings.push(t.raw);
  }

  const uniq = (list: string[]) => [...new Set(list.map((x) => x.trim()).filter(Boolean))];
  return {
    blocked: uniq(out.blocked),
    confirm: out.confirm.filter((c, i, all) => all.findIndex((x) => plain(x.term) === plain(c.term)) === i),
    warnings: uniq(out.warnings),
  };
}

/** The doubtful word with its neighbours, so the question reads as a phrase. */
function phraseAround(chunk: string, t: Token): string {
  const words = chunk.trim().split(/\s+/);
  if (words.length <= 5) return chunk.trim();
  const at = words.findIndex((w) => w.includes(t.raw));
  return words.slice(Math.max(0, at - 2), at + 3).join(" ");
}

/** Names of a requirement row, for whoever builds text from it. */
export const rowNames = (r: Row) => namesOf(r.req);
