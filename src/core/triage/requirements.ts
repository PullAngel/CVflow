/**
 * What a posting asks for, in its own words. The known technology list cannot
 * name everything, so requirement lines are read too. A line this cannot turn
 * into terms is returned as such: better shown to the person than ignored.
 */
const HEADING = /^(requisitos|requerimientos|requirements|lo que buscamos|que buscamos|se requiere|perfil buscado|perfil|conocimientos|skills|qualifications|what we.re looking|excluyente|deseable|nice to have|must have)\b.{0,30}$/i;
const OTHER_HEADING = /^(beneficios|ofrecemos|que ofrecemos|qué ofrecemos|sobre |acerca |responsabilidades|tareas|funciones|benefits|we offer|about |responsibilities)\b|^.{0,40}:$/i;
const TRIGGER = /(?:experiencia|conocimientos?|manejo|dominio|certificaci[oó]n(?:es)?|experience|knowledge|proficiency)\s+(?:(?:comprobable|s[oó]lid[oa]s?|previa|avanzad[oa]s?)\s+)?(?:en|con|de|in|with|of)\s+/i;
/** Words around a requirement that are not part of its name. */
const FILLER = /^(?:al menos|m[ií]nimo|deseable|excluyente|herramientas?|lenguajes?|tecnolog[ií]as?|nivel|de|del|en|con|la|el|los|las|un|una|the|a|an)\s+|\s+(?:excluyente|deseable|avanzad[oa]s?|intermedi[oa]s?|b[aá]sic[oa]s?|[ABC][12]|plus)$/i;
const GENERIC = /^(?:experiencia|conocimientos?|similar(?:es)?|afines|otros?|etc|experience|related)$/i;

function clean(chunk: string): string {
  let out = chunk.trim().replace(/[.:!]+$/, "");
  for (let before = ""; before !== out;) {
    before = out;
    out = out.replace(FILLER, "").trim();
  }
  return out;
}

const isTerm = (t: string) => /\p{L}{2}/u.test(t) && t.split(/\s+/).length <= 3 && !/\d\s*(?:años|years)/i.test(t) && !GENERIC.test(t);

function termsOf(line: string): string[] {
  const trigger = TRIGGER.exec(line);
  const rest = trigger ? line.slice(trigger.index + trigger[0].length).split(/[.;:(]/)[0] : line;
  const chunks = rest.split(/,|;|\/|\s+(?:y|e|o|and|or)\s+/i).map(clean).filter(Boolean);
  // Without a trigger, a long chunk means the line is a sentence, not a list.
  if (!trigger && !chunks.every(isTerm)) return [];
  return chunks.filter(isTerm);
}

export function requirementsOf(text: string): { line: string; terms: string[] }[] {
  const out: { line: string; terms: string[] }[] = [];
  let inside = false;
  for (const raw of text.split("\n")) {
    const line = raw.trim().replace(/^(?:[-•*·▪●]|\d{1,2}[.)])\s*/, "");
    if (!line) continue;
    const title = line.replace(/:$/, "");
    if (HEADING.test(title)) { inside = true; continue; }
    if (OTHER_HEADING.test(line)) { inside = false; continue; }
    if (inside || TRIGGER.test(line)) out.push({ line, terms: termsOf(line) });
  }
  return out;
}
