/**
 * What a posting asks for, one requirement at a time, each with the posting's
 * own words, how strict it is and what kind of thing it is. Works on the
 * device, for any trade; the AI's reading is merged in later (mergeAnalysis).
 *
 * "mencionado" is the honest fourth kind: the posting names it, usually among
 * the tasks, without saying whether it is required.
 */
import { conceptsIn, productsIn, provenBy } from "./vocabulary";
import { TECH } from "../tailor/evidence";
import { contentStems, isGeneric, keyStems, plain, says, tokens } from "./words";

export type RequirementKind = "excluyente" | "obligatorio" | "deseable" | "mencionado";
export type RequirementArea =
  | "habilidad" | "años" | "idioma" | "título" | "matrícula" | "permiso" | "ubicación" | "turno" | "personal";

export interface Requirement {
  id: string;
  quote: string;
  /** Short name to show: "SIEM", "Inglés C1". */
  term: string;
  kind: RequirementKind;
  area: RequirementArea;
  /** Any of these proves it: alternatives the posting gives, other names. */
  variants: string[];
  /** Names the AI suggests for the same thing. They prove nothing: they lead to a question. */
  suggested?: string[];
  /** Years: the least it asks for. */
  min?: number;
  /** Languages: the CEFR level it asks for, "" when it names none. */
  cefr?: string;
}

const STRICT: Record<RequirementKind, number> = { excluyente: 3, obligatorio: 2, deseable: 1, mencionado: 0 };
export const strictness = (k: RequirementKind) => STRICT[k];

/* -------------------------------- sections -------------------------------- */

type Section = "strict" | "must" | "nice" | "other" | "skip" | "none";

const TAIL = "(?:\\s+(?:excluyentes?|t[eé]cnicos?|m[ií]nimos?|del? puesto|para el puesto|principales|requerid[oa]s?|y habilidades|y experiencia|de formaci[oó]n|especialmente|contar con|si adem[aá]s tienes|skills?(?: & experience)?|del perfil|b[aá]sicos))*";
const heading = (words: string) => new RegExp(`^(?:${words})${TAIL}(?:\\s*\\([^)]*\\))?\\s*[:?]*$`, "i");
const SECTIONS: [Section, RegExp][] = [
  ["nice", heading("deseables?|requisitos deseables|nice to have|bonus(?: skills)?|se valorar[aá]n?|ser[aá] valorado|ser[aá] un plus|plus|preferred(?: qualifications)?|valoramos|suma(?: puntos)?")],
  ["strict", heading("requisitos excluyentes|excluyentes?|condiciones excluyentes")],
  ["must", heading("(?:los |son |¿?cu[aá]les son los )?requisitos|requerimientos|requerido|requirements|(?:¿?)?(?:lo )?qu[eé] (?:buscamos|esperamos de vos|necesit[aá]s(?: para ser parte del equipo)?|estamos buscando)|lo que (?:buscamos|requiere esta oportunidad|esperamos)(?: en vos)?|se requiere|perfil(?: buscado)?|conocimientos|skills|qualifications|must[- ]have|what we.?re looking for|a nivel (?:t[eé]cnico|personal)")],
  ["skip", heading("(?:¿?)?(?:qu[eé] )?(?:te )?(?:ofrecemos|ofrecen|ofrece)|se ofrece|beneficios?|benef[ií]cios|benefits|we offer|sobre .{0,40}|acerca .{0,40}|about .{0,40}|(?:¿?)?por qu[eé] .{0,40}|why .{0,40}|(?:¿?)?qu[eé] hace la compa[nñ][ií]a")],
  ["other", heading("(?:entre |ser[aá]n |dentro de )?(?:sus? |las )?(?:principales )?(?:responsabilidades|tareas|funciones)(?: principales| y responsabilidades| para desarrollar| a desarrollar)?(?: se encuentran| ser[aá]n)?|(?:¿?)?qu[eé] vas a hacer|ser[aá]s responsable por|what you.?ll do|responsibilities|condiciones .{0,30}|lugar de trabajo|zona(?: de trabajo)?|ubicaci[oó]n|horario|modalidad")],
];

function sectionOf(line: string): Section | null {
  const text = line.replace(/^\*+|\*+$/g, "").trim();
  if (text.split(/\s+/).length > 10) return null;
  return SECTIONS.find(([, re]) => re.test(text))?.[0] ?? null;
}
/** "Requisitos: Java, SQL" is a heading and its content in one line. */
function inlineSection(line: string): { section: Section; rest: string } | null {
  const m = /^([^:]{3,45}):\s*(\S.*)$/.exec(line);
  const section = m && sectionOf(`${m[1]}:`);
  return m && section ? { section, rest: m[2] } : null;
}

/* --------------------------------- lines ---------------------------------- */

const EXCLUDING = /\bexcluyente|indispensable|imprescindible|mandatory|\bmust\b/i;
const NICE = /\bno excluyente|not required|deseable|ser[aá]n? valorad|se valor|valorar[aá]|suma puntos|nice to have|\bbonus\b|(?:es|ser[aá]) un plus|\bplus\b/i;
const ASKS = /\b(?:buscamos|pedimos|requerimos|necesitamos|se requiere|requiere contar|sumamos|contar con|we are looking|required)\b/i;
const YEARS_ASKED = /m[ií]nim[oa]|al menos|at least/i;

function kindOf(line: string, section: Section): RequirementKind {
  if (NICE.test(line)) return "deseable";
  if (EXCLUDING.test(line)) return "excluyente";
  if (section === "strict") return "excluyente";
  if (section === "must") return "obligatorio";
  if (section === "nice") return "deseable";
  return section === "none" && (ASKS.test(line) || YEARS_ASKED.test(line) || TRIGGER.test(line)) ? "obligatorio" : "mencionado";
}

const TRIGGER = /(?:experiencia|cursos?|conocimientos?|manejo|dominio|certificaci[oó]n(?:es)?|experience|knowledge|proficiency|familiaridad|understanding|familiarity)\s+(?:(?:comprobable|s[oó]lid[oa]s?|previa|avanzad[oa]s?|b[aá]sic[oa]s?|t[eé]cnic[oa]s?|generales|en el|fundamentales|introductorios|deseables?)\s*:?\s+)*(?:o conocimientos\s+)?(?:en|con|de|in|with|of|como|sobre)\s+/i;
/** The company talking about itself. */
const COMPANY = /^(?:somos|nuestr|empresa |importante |desde \d{4})|\b(?!buscamos|pedimos|requerimos|necesitamos|valoramos|sumamos)\p{L}{3,}(?:amos|emos|imos)\b(?!.*\b(?:buscamos|pedimos|requerimos|necesitamos)\b)/iu;
/** Attitudes: real requests, but a CV line cannot prove or deny them. */
export const ATTITUDE = /proactiv|responsab|compromi|iniciativa|empat|comunicaci|liderazgo|leadership|trabajo en equipo|teamwork|organizad|organizaci[oó]n|dinami|predispos|aut[oó]nom|resolutiv|vocaci|trato|presencia|creativ|puntual|adapta|actitud|motivaci|ganas|problem[- ]solving|attention to detail|orientad[oa] a|perfil comercial|anal[ií]tic[oa]s?$/i;

/** Words around a requirement that are not part of its name. */
const FILLER = /^(?:al menos|m[ií]nimo|mínima|deseable|excluyente|buen|herramientas? de|herramientas?|lenguajes?|tecnolog[ií]as?|sistemas? operativos?|metodolog[ií]as? [aá]giles|nivel|idealmente|preferentemente|b[aá]sicos? de|other|de|del|en|con|la|el|los|las|un|una|the|a|an|vos|contar con|tener|poseer|proyectos con)\s+|\s+(?:excluyente|deseable|avanzad[oa]s?|intermedi[oa]s?|b[aá]sic[oa]s?|[ABC][12]|plus|a nivel.*|platforms?|tools?|solutions?|o similar(?:es)?|similares|entre otras|etc)$/i;
const EMPTY = /^(?:experiencia|conocimientos?|similar(?:es)?|afines|otros?|etc|experience|related|equivalentes?|tools?)$/i;

function clean(chunk: string): string {
  let out = chunk.replace(/\((?:excluyente|deseable|no excluyente)[^)]*\)?/gi, " ").trim().replace(/[.:!)\s]+$/, "").replace(/^[(\s]+/, "");
  for (let before = ""; before !== out;) {
    before = out;
    out = out.replace(FILLER, "").trim();
  }
  return out;
}

/** "TCP/IP", "CI/CD", "HTTP/HTTPS": one name. "Scrum/Kanban", "Informes/reportes": two. */
const ONE_NAME = /^(?:TCP\/IP|CI\/CD|UX\/UI|IDS\/IPS|EDR\/XDR|HTTP\/HTTPS|PL\/SQL|ITIL\/ITSM)$/i;
const splitSlash = (chunk: string) =>
  /\//.test(chunk) && !/\s\S*\/|\/\S*\s/.test(chunk) && !ONE_NAME.test(chunk) && chunk.split("/").every((p) => p.length > 2)
    ? chunk.split("/") : [chunk];

/** Cuts a list at the commas outside parentheses. */
function listParts(text: string): { parts: string[]; anyOf: boolean } {
  const parts: string[] = [];
  let depth = 0;
  let from = 0;
  for (let i = 0; i < text.length; i++) {
    if (text[i] === "(") depth += 1;
    if (text[i] === ")") depth = Math.max(0, depth - 1);
    if (!depth && /[,;]/.test(text[i])) { parts.push(text.slice(from, i)); from = i + 1; }
  }
  parts.push(text.slice(from));
  const last = parts.flatMap((p) => p.split(/(?<!\([^)]*)\s+(?:y\/o|y|e|o|u|and|or)\s+(?![^(]*\))/i));
  return { parts: last, anyOf: /\s(?:o|u|or|y\/o)\s/i.test(text.replace(/\([^)]*\)/g, "")) };
}

interface Term { term: string; variants: string[] }
const known = (text: string) => conceptsIn(text).length > 0 || productsIn(text).length > 0;
const nameLike = (t: string) => /[+#]|\p{L}\d|\d\p{L}|^\p{Lu}{2,}s?$|\p{Ll}\p{Lu}/u.test(t);

/** "EDR (CrowdStrike, SentinelOne)" is EDR, with two examples that prove it. */
function withExamples(chunk: string): Term {
  const m = /^([^()]+)\(([^)]*)\)?/.exec(chunk);
  if (!m) return { term: clean(chunk), variants: [] };
  const examples = m[2].split(/,|\s+(?:y|o|and|or)\s+/i).flatMap(splitSlash).map(clean).filter((x) => x && (known(x) || nameLike(x) || /^\p{Lu}/u.test(x) || !/similar|excluyente|deseable/i.test(x)) && x.split(/\s+/).length <= 3 && !EMPTY.test(x) && !/^(?:excluyente|deseable)|similar/i.test(x));
  return { term: clean(m[1]), variants: examples };
}

/** `listed` = the line sits in a list of requirements, so short bare chunks are requests. */
function termsOf(line: string, inList: boolean, own: string[]): Term[] {
  const trigger = TRIGGER.exec(line);
  let body = trigger ? line.slice(trigger.index + trigger[0].length) : line;
  // "Experiencia en manejo de caja": what is asked for is after the last one.
  for (let next = trigger && TRIGGER.exec(body); next && next.index === 0; next = TRIGGER.exec(body)) body = body.slice(next[0].length);
  const upTo = body.split(/[.;](?:\s|$)/)[0].replace(/,?\s*(?:preferentemente en|idealmente|para)\s.*$/i, (m) => (/idealmente/i.test(m) ? m.replace(/idealmente/i, ",") : ""));
  const afterColon = /^[^:,]{2,40}:\s*(.+)$/.exec(upTo);
  const lead = afterColon ? withExamples(upTo.slice(0, upTo.indexOf(":"))) : null;
  // "Buscamos QA: SQL, Postman": before the colon is the job, after it what it takes.
  const job = /^(?:buscamos|sumamos|incorporamos|necesitamos|we(?:'re| are) (?:looking for|hiring))\b/i.test(line);
  if (lead && known(lead.term) && !job) return [lead];
  const text = afterColon && !trigger ? afterColon[1] : upTo;
  const { parts, anyOf } = listParts(text);
  const terms = parts.map(withExamples)
    .flatMap((t) => (t.variants.length ? [t] : splitSlash(t.term).map((x) => ({ term: clean(x), variants: [] as string[] }))))
    .filter((t) => /\p{L}{2}/u.test(t.term) && !EMPTY.test(t.term) && !ATTITUDE.test(t.term));
  const short = (t: Term) => t.term.split(/\s+/).length <= (trigger ? 8 : 3);
  // Without a trigger, long chunks mean a sentence: keep only names that are known or look like one.
  const listed = (trigger || ((inList || (job && afterColon)) && terms.every(short)) ? terms.filter(short) : []).filter((t) => keyStems(t.term).length);
  const found = listed.length ? listed : named(line, own);
  if (anyOf && found.length > 1 && found.every((t) => known(t.term) || nameLike(t.term))) {
    return [{ term: found.map((t) => t.term).join(" / "), variants: found.flatMap((t) => [t.term, ...t.variants]) }];
  }
  return found;
}

/** Where the job is, not something to know. */
const PLACES = new Set(["soc", "noc"]);

/** Known names inside a sentence. */
function named(text: string, own: string[]): Term[] {
  const products = productsIn(text);
  const concepts = conceptsIn(text).filter((c) => !products.some((p) => says(p, c.name)));
  // A general name is not listed apart when a narrower one already covers the same words.
  const kept = concepts.filter((c) => !concepts.some((d) => d !== c && says(d.name, c.name) && !says(c.name, d.name)));
  const extra = tokens(text).filter((t, i) => i > 0 && /^\p{Lu}[\p{Lu}\d+#]{2,}$/u.test(t.raw) && !known(t.raw)).map((t) => t.raw);
  // Names the person uses for their own skills, and technologies written in lowercase.
  const mine = own.filter((n) => says(text, n) && !kept.some((c) => says(c.name, n)));
  const tech = tokens(text).filter((t) => TECH.has(plain(t.raw)) && !PLACES.has(plain(t.raw)) && !known(t.raw)).map((t) => t.raw);
  return [...kept.map((c) => surface(text, c.name)), ...products.map((p) => surface(text, p)), ...mine.map((n) => surface(text, n)), ...tech, ...extra]
    .filter((t, i, all) => all.findIndex((x) => plain(x) === plain(t)) === i)
    .map((term) => ({ term, variants: [] }));
}
/** The spelling the posting uses, when it is there as such. */
function surface(text: string, name: string): string {
  const at = plain(text).indexOf(plain(name));
  return at < 0 ? name : text.slice(at, at + name.length);
}

/* ------------------------------- gate readers ------------------------------ */

const NUMBER_WORDS: Record<string, number> = { un: 1, uno: 1, una: 1, one: 1, dos: 2, two: 2, tres: 3, three: 3, cuatro: 4, four: 4, cinco: 5, five: 5, seis: 6, six: 6, siete: 7, seven: 7, ocho: 8, eight: 8, nueve: 9, nine: 9, diez: 10, ten: 10 };
const NUM = `(\\d{1,2}|${Object.keys(NUMBER_WORDS).join("|")})`;
const YEARS = new RegExp(`(?<![\\p{L}\\d])${NUM}(?:\\s*(?:a|-|–|to|o|y)\\s*(\\d{1,2}))?\\s*(?:\\+|o m[aá]s|or more)?\\s*(?:a[nñ]os?|years?)(?!\\p{L})`, "iu");
const toNumber = (s: string) => Number(NUMBER_WORDS[plain(s)] ?? s);

/** Years of the company, or of the person's age, are not years of experience. */
const NOT_EXPERIENCE = /\bedad\b|mayor(?:es)? de|\bage\b|historia|trayectoria (?:en el|de la|como)|en el mercado|somos|empresa (?:con|que)|de vida/i;

export function yearsIn(line: string): { min: number; field: string } | null {
  const m = YEARS.exec(line);
  if (!m || NOT_EXPERIENCE.test(line) || COMPANY.test(line)) return null;
  const about = /experien|trayectoria|trabaj|posici|puesto|\ben\s+\p{L}|\bin\s+\p{L}/iu;
  if (!about.test(line)) return null;
  const rest = `${line.slice(0, m.index)} ${line.slice(m.index + m[0].length)}`;
  return { min: toNumber(m[1]), field: clean(rest.replace(/\([^)]*excluyente[^)]*\)/gi, "").replace(/experiencia|experience|comprobable|m[ií]nim[oa]|al menos|at least|previa|excluyente|deseable|\bde\b|\bcontar\b|\bcon\b|se requiere/gi, " ").replace(/\s+/g, " ")) };
}

const LANGUAGES: [string, RegExp][] = [
  ["Inglés", /ingl[eé]s|\benglish\b/i], ["Portugués", /portugu[eé]s|\bportuguese\b/i], ["Francés", /franc[eé]s|\bfrench\b/i],
  ["Alemán", /alem[aá]n|\bgerman\b/i], ["Italiano", /italiano|\bitalian\b/i],
];
export const CEFR = ["A1", "A2", "B1", "B2", "C1", "C2"];
/** The level words of a posting, as a CEFR level. */
export function cefrOf(text: string): string {
  const said = /\b([ABC][12])\b/.exec(text)?.[1];
  if (said) return said;
  if (/biling|nativ|native/i.test(text)) return "C2";
  if (/fluid|fluent|avanzad|advanced/i.test(text)) return "C1";
  if (/upper|intermedi[oa] ?alt/i.test(text)) return "B2";
  if (/intermedi|t[eé]cnico|medio/i.test(text)) return "B1";
  if (/b[aá]sic|lectura|basic/i.test(text)) return "A2";
  return "";
}

const STUDY = /secundari[oa]s?\b|bachiller|t[ií]tulo\b|licenciad|licenciatura|tecnicatura|t[eé]cnic[oa] (?:en|o tecn|mec|elec)|\bingenier[ií]a (?:en|de)|\bingenier[oa]\/?a? (?:en|de)|universitari|terciari|estudiantes?\b|graduad|recibid|formaci[oó]n (?:en|universitaria|acad)|estudios (?:en|de|completos|univ)|\bdegree\b|bachelor/i;
const LICENCE = /matr[ií]cula|\bcarnet\b|registro de conducir|licencia de conducir|driver.?s licen[cs]e|licensed/i;
const PERMIT = /permiso de trabajo|work (?:permit|authorization)|authori[sz]ed to work|autorizaci[oó]n (?:para|de) trabaj|\bvisa\b|residencia legal/i;
const MOBILITY = /movilidad propia|disponibilidad para viajar|veh[ií]culo propio|willing to travel/i;
const PLACE = /\bresidir|\bresidente|\bvivir en|cercan[ií]as|zona de residencia|based in\b/i;
const SHIFT = /turnos? (?:rotativ|noche|noct|tarde|ma[nñ]ana|disponible)|24\s?[x/]\s?7|guardias? (?:rotativ|pasiv|activ)|noches|fin(?:es)? de semana|feriados|horarios? rotativ|\bshifts?\b|jornada completa|lunes a (?:s[aá]bado|domingo)|disponibilidad (?:horaria|full)/i;

const MARK = /^(?:[-•*·▪●◦–]|\d{1,2}[.)])\s*/;
const tidy = (raw: string) => raw.replace(/\*\*/g, "").trim().replace(MARK, "").replace(MARK, "").replace(/^\[ \]/, "").trim();

/* --------------------------------- reader --------------------------------- */

/** `own`: how the person names their own skills, so any trade's words are recognised in prose. */
export function readRequirements(posting: string, own: string[] = []): Requirement[] {
  const out: Requirement[] = [];
  const lines = posting.split("\n").map(tidy).filter(Boolean);
  let section: Section = "none";
  const titleWords = new Set<string>();
  let title = "";

  const push = (r: Omit<Requirement, "id">) => {
    const same = out.find((x) => x.area === r.area && (r.area !== "habilidad" && r.area !== "personal"
      ? r.area === "turno" || r.area === "permiso" ? plain(x.term) === plain(r.term) : r.area !== "años" && r.area !== "título" ? plain(x.term.split(" ")[0]) === plain(r.term.split(" ")[0]) : plain(x.quote) === plain(r.quote)
      : sameTerm(x.term, r.term)));
    if (!same) { out.push({ ...r, id: `r${out.length + 1}` }); return; }
    same.variants = [...new Set([...same.variants, ...r.variants])];
    // The strictest mention rules; a later mention among the tasks adds nothing.
    if (STRICT[r.kind] > STRICT[same.kind]) Object.assign(same, { kind: r.kind, quote: r.quote, term: r.term, min: r.min ?? same.min, cefr: r.cefr || same.cefr });
  };

  lines.forEach((line, i) => {
    const heading = sectionOf(line);
    if (heading) { section = heading; return; }
    const inline = inlineSection(line);
    // "Lugar de trabajo: X" speaks for its own line; "Requisitos: …" opens a list.
    if (inline && inline.section !== "other" && inline.section !== "skip" && !(section === "strict" && inline.section === "must")) section = inline.section;
    if (inline && (inline.section === "skip" || inline.section === "other") && !SHIFT.test(line)) return;
    // The first line of several is the job's name, not a request.
    if (i === 0 && lines.length > 1 && line.split(/\s+/).length <= 14 && !/[.:]$/.test(line) && !TRIGGER.test(line)) {
      contentStems(line).forEach((s) => titleWords.add(s));
      title = line;
      return;
    }
    if (section === "skip") return;
    const content = inline ? inline.rest : line;
    // Prose is read sentence by sentence, so "suma puntos si…" stays in its own.
    const pieces = content.length > 160 || /[.!?]\s+\p{Lu}/u.test(content) ? content.split(/(?<=[.!?])\s+(?=\p{Lu})(?!(?:No )?(?:excluyente|deseable))/iu) : [content];
    for (const quote of pieces) readLine(quote, section);
  });

  function readLine(quote: string, sec: Section) {
    if (sec !== "must" && sec !== "strict" && sec !== "nice" && COMPANY.test(quote)) return;
    const kind = kindOf(quote, sec);
    const asked = kind !== "mencionado";
    let taken = false;
    if (LICENCE.test(quote)) {
      const name = LICENCE.exec(quote)![0];
      push({ quote, term: surfaceFrom(quote, name), kind, area: "matrícula", variants: [] });
      taken = !STUDY.test(quote);
    }
    if (PERMIT.test(quote)) { push({ quote, term: "Permiso de trabajo", kind, area: "permiso", variants: [] }); taken = true; }
    if (MOBILITY.test(quote)) { push({ quote, term: surfaceFrom(quote, MOBILITY.exec(quote)![0]), kind, area: "permiso", variants: [] }); taken = true; }
    if (SHIFT.test(quote)) {
      push({ quote, term: surfaceFrom(quote, SHIFT.exec(quote)![0]), kind, area: "turno", variants: [] });
      taken = taken || !TRIGGER.test(quote);
    }
    if (PLACE.test(quote)) { push({ quote, term: "Dónde vives", kind, area: "ubicación", variants: [quote] }); taken = true; }
    const language = LANGUAGES.find(([, re]) => re.test(quote));
    if (language) {
      const from = quote.search(language[1]);
      const cefr = cefrOf(quote.slice(Math.max(0, from - 25), from + 60));
      push({ quote, term: [language[0], cefr].filter(Boolean).join(" "), kind, area: "idioma", variants: [], cefr });
      if (quote.length < 90) taken = true;
    }
    const years = asked || section === "none" ? yearsIn(quote) : null;
    if (years && years.min > 0) {
      push({ quote, term: `${years.min} ${years.min === 1 ? "año" : "años"}`, kind: asked ? kind : "obligatorio", area: "años", variants: [years.field], min: years.min });
      taken = true;
    } else if (years) taken = true;
    if (asked && STUDY.test(quote.replace(/experiencia t[eé]cnica|ingl[eé]s t[eé]cnico/gi, "")) && !/^experiencia/i.test(quote)) {
      push({ quote, term: short(quote), kind, area: "título", variants: [] });
      taken = true;
    }
    if (taken) return;
    const terms = asked ? termsOf(quote, sec !== "none" && sec !== "other", own) : named(quote, own);
    // The job's own name repeated in the text is not something it asks for.
    const isJob = (t: Term) => keyStems(t.term).every((s) => titleWords.has(s)) || (title && sameTerm(title, t.term))
      || conceptsIn(title).some((c) => c.concept.same.some((n) => plain(n) === plain(t.term)));
    const fresh = terms.filter((t) => !isJob(t) || (asked && TRIGGER.test(quote)));
    for (const t of fresh) push({ quote, term: t.term, kind, area: "habilidad", variants: t.variants });
    if (!terms.length && asked && sec !== "none") push({ quote, term: short(quote), kind, area: "personal", variants: [] });
  }
  return out;
}

const short = (text: string) => { const t = clean(text); return t.length > 70 ? `${t.slice(0, 67).trimEnd()}…` : t; };
const surfaceFrom = (quote: string, hit: string) => {
  const at = quote.toLowerCase().indexOf(hit.toLowerCase());
  const word = quote.slice(at).split(/[,.;()]/)[0].split(/\s+/).slice(0, 5).join(" ");
  return word.charAt(0).toUpperCase() + word.slice(1);
};

export function sameTerm(a: string, b: string): boolean {
  if (plain(a) === plain(b)) return true;
  const x = conceptsIn(a), y = conceptsIn(b);
  return x.some((c) => y.some((d) => d.concept === c.concept) && says(c.name, a) && y.some((d) => says(d.name, b)));
}

/** Other names worth searching for each requirement: the posting's own, the vocabulary's. */
export const namesOf = (r: Requirement): string[] =>
  [...new Set([r.term, ...r.variants].flatMap((t) => provenBy(t)))].filter((t) => t && !isGeneric(plain(t)));

/* ------------------------------ AI's reading ------------------------------ */

/**
 * Adds what the AI read. An entry counts only if its quote is really in the
 * posting; the areas that can leave someone out stay with the local reader,
 * which is the one the tests pin down.
 */
export function mergeAnalysis(
  local: Requirement[], posting: string,
  fromAi: { quote: string; term: string; kind: RequirementKind; variants: string[] }[] = [],
): Requirement[] {
  const text = plain(posting).replace(/\s+/g, " ");
  const out = local.map((r) => ({ ...r, variants: [...r.variants] }));
  for (const a of fromAi) {
    const quote = plain(a.quote).replace(/\s+/g, " ").trim();
    if (quote.length < 3 || !text.includes(quote) || !a.term.trim()) continue;
    // Its short name must come from the posting too: "Kubernetes" for a line on Docker is not a reading.
    const said = keyStems(a.term);
    if (!said.length || !said.some((s) => contentStems(a.quote).includes(s) || says(a.quote, a.term))) continue;
    const gate = LICENCE.test(a.quote) || PERMIT.test(a.quote) || yearsIn(a.quote) || LANGUAGES.some(([, re]) => re.test(a.term)) || PLACE.test(a.quote) || STUDY.test(a.term) || SHIFT.test(a.term);
    if (gate || ATTITUDE.test(a.term)) continue;
    const same = out.find((r) => r.area === "habilidad" && sameTerm(r.term, a.term));
    if (same) {
      same.suggested = [...new Set([...(same.suggested ?? []), ...a.variants])];
      continue;
    }
    // A line the local reader could not turn into terms is replaced by the AI's reading of it.
    const unread = out.findIndex((r) => r.area === "personal" && plain(r.quote).includes(quote.slice(0, 40)));
    const kind = kindOf(a.quote, "none");
    out.push({
      id: `r${out.length + 1}`, quote: a.quote.trim(), term: a.term.trim(), area: "habilidad", variants: [], suggested: a.variants,
      kind: unread >= 0 ? out[unread].kind : kind === "mencionado" ? a.kind : kind,
    });
    if (unread >= 0) out.splice(unread, 1);
  }
  return out;
}
