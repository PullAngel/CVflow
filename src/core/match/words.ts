/**
 * Comparing words across the ways people write them: "liquidé sueldos" and
 * "liquidación de sueldos" name the same task. A light stemmer for Spanish and
 * English, only for matching. Nothing it returns is ever shown.
 */
export const plain = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

const WORD = /[\p{L}\p{N}][\p{L}\p{N}+#./&'-]*/gu;
const trim = (w: string) => w.replace(/[./&'-]+$/, "");

/** Same root, different spelling. */
const IRREGULAR: Record<string, string> = {
  prueb: "prob", vent: "vend", aten: "atend", tester: "test", testing: "test", tests: "test",
  bachill: "bachiller", seg: "segur",
};
const SUFFIXES = [
  "ativo", "ativa", "amiento", "imiento", "acion", "icion", "cion", "ador", "adora", "edor", "edora", "idor", "ando", "iendo", "aron", "ieron", "ado", "ada", "ido", "ida", "aba", "ing", "ed", "ar", "er", "ir",
];

export function stem(word: string): string {
  let w = plain(trim(word));
  // Acronyms, short names and anything with a symbol or a digit are compared whole.
  if (/[^a-z]/.test(w)) return w.replace(/(?<=[a-z]{2})s$/, "");
  if (w.length <= 4) return w.length === 4 && /[aeiou]s$/.test(w) ? w.slice(0, 3) : w;
  if (IRREGULAR[w]) return IRREGULAR[w];
  w = w.replace(/ces$/, "z").replace(/(?<=[^aeiou])es$|(?<=[aeiou])s$/, "").replace(/sion$/, "s");
  const cut = SUFFIXES.find((s) => w.endsWith(s) && w.length - s.length >= 3);
  if (cut) w = w.slice(0, -cut.length);
  while (w.length > 4 && /[aeiou]$/.test(w)) w = w.slice(0, -1);
  return IRREGULAR[w] ?? w;
}

const STOP = new Set(`
  a al ante bajo con contra cual cuales cuando de del desde donde e el ella ellas ellos en entre era es esa ese eso esta este
  esto fue ha han hasta hay la las le les lo los mas me mi mis muy nos o otra otras otro otros para pero por que quien se ser si
  sin sobre son su sus tal tambien te tu un una uno unos unas y ya vos sos i am an and are as at be been by for from has have in
  into is it its of on or other our the their this that to via was were who will with you your not no
`.trim().split(/\s+/));

/** Words any CV or posting uses; they say nothing about what someone can do. */
const GENERIC = new Set(`
  experiencia experience conocimiento knowledge manejo dominio basico basic avanzado intermedio solido solid fuerte buen buena
  excelente capacidad ability habilidad skill herramienta tool plataforma platform sistema system tecnologia aplicacion similar
  afines relacionado related equivalente previa comprobable minimo minima menos nivel level area puesto posicion position rol
  role cargo tarea trabajo work empresa company equipo team contar tener poseer realizar uso usar utilizar general generales
  diferente distinto diverso principal propio personal profesional professional persona gente dia mes semana ano year hora vez
  incluyendo incluido entre mediante segun etcetera etc orientacion cumplimiento desarrollo participacion lectura especifico
  necesario requerido preferentemente idealmente preferible deseable excluyente vigente actual completo proceso procedimiento
  tecnica tecnico contacto tipo forma parte junto dentro fuera alto alta baja medio nuevo nueva resultado ambiente entorno
  institucion preferred required strong good understanding familiarity common operativo modulo zona rubro
`.trim().split(/\s+/).map(stem));

export interface Token { raw: string; stem: string; index: number }

export function tokens(text: string): Token[] {
  const out: Token[] = [];
  for (const m of text.matchAll(WORD)) {
    const raw = trim(m[0]);
    if (!raw) continue;
    out.push({ raw, stem: stem(raw), index: m.index });
  }
  return out;
}

export const isStop = (t: Token | string) => STOP.has(plain(typeof t === "string" ? t : t.raw));
export const isGeneric = (stemmed: string) => GENERIC.has(stemmed);

/** The stems that carry meaning. "web/API" also counts as its parts. */
export function contentStems(text: string): string[] {
  return tokens(text).flatMap((t) => {
    if (isStop(t) || /^\d+$/.test(t.raw)) return [];
    const parts = /[/-]/.test(t.raw) ? t.raw.split(/[/-]/).filter((p) => p.length > 1).map(stem) : [];
    return [t.stem, ...parts];
  }).filter((s, i, all) => all.indexOf(s) === i);
}

export const keyStems = (text: string) => contentStems(text).filter((s) => !isGeneric(s));

/**
 * Whether `phrase` is said in `text`: all its content words close together, in
 * any order. "Concilié cuentas bancarias" says "conciliación bancaria".
 */
export function says(text: string | Token[], phrase: string): boolean {
  const want = tokens(phrase).filter((t) => !isStop(t)).map((t) => t.stem);
  if (!want.length) return false;
  const have = typeof text === "string" ? tokens(text) : text;
  const content = have.filter((t) => !isStop(t)).flatMap((t) =>
    /[/-]/.test(t.raw) && !want.includes(t.stem) ? t.raw.split(/[/-]/).filter(Boolean).map(stem) : [t.stem]);
  const span = want.length + (want.length > 1 ? 2 : 0);
  for (let i = 0; i < content.length; i++) {
    if (!want.includes(content[i])) continue;
    const window = content.slice(i, i + span);
    if (want.every((w) => window.includes(w))) return true;
  }
  return false;
}
