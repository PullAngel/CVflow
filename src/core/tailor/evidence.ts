/**
 * What does the user's own material actually back?
 *
 * Every check here compares AI-written text against the Professional Base
 * (plus what the user typed themselves). The model's own "before" field is
 * never used as evidence: it is model output, so trusting it lets a
 * fabrication authorise itself.
 *
 * This is a heuristic, not a proof. It reliably stops unknown technologies,
 * proper names and figures; it cannot catch every way of overstating a fact,
 * which is why nothing is applied without the user reading it.
 */
import type { ProfessionalBase } from "../domain/model";

export interface Evidence {
  words: Set<string>;
  numbers: Set<string>;
}

/** Never evidence: private data the AI does not receive, and internal ids. */
const IGNORED_KEYS = new Set([
  "id", "phone", "salary", "notes", "tags", "schemaVersion", "updatedAt",
  // Synonyms help match a posting; they are not a claim the person made.
  "aliases", "status",
  // Translations back a claim only while their original is still in the Base: see buildEvidence.
  "translations",
]);

/** Technologies that must be in the base even when written in lowercase. */
export const TECH = new Set(`
  docker kubernetes jenkins terraform ansible selenium cypress playwright appium postman jmeter
  python java javascript typescript kotlin golang ruby php scala perl sql nosql mysql postgresql
  postgres mongodb redis oracle aws azure gcp linux react angular vue svelte node nodejs django
  flask fastapi laravel rails dotnet git github gitlab bitbucket jira confluence figma tableau
  powerbi salesforce sap kafka rabbitmq graphql splunk wireshark nmap burp metasploit kali siem
  soc nist owasp scrum kanban devops devsecops cicd pytest junit testng cucumber webdriver
`.trim().split(/\s+/));

/** Capitalised mid-sentence without being a name (months, common headings). */
const COMMON = new Set(`
  enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre
  january february march april may june july august september october november december
  the and for with una los las del con para
`.trim().split(/\s+/));

/** Words that raise the claimed role or level without adding any new fact. */
const INFLATION = [
  "lider", "dirig", "gestion", "encabez", "expert", "especialist", "senior", "avanzad",
  "dominio", "arquitect", "spearhead", "managed", "advanced", "proficien", "mastery",
];

const WORD = /[\p{L}\p{N}][\p{L}\p{N}+#./'-]*/gu;
const NUMBER = /\d+(?:[.,]\d+)*/g;

const trimPunct = (w: string) => w.replace(/[./'-]+$/, "");
const plain = (w: string) => w.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
/** "40.000", "40,000" and "40000" are the same figure. */
const normalizeNumber = (n: string) => n.replace(/[.,](?=\d{3}(?!\d))/g, "").replace(",", ".");

function collect(value: unknown, out: string[]): void {
  if (typeof value === "string") out.push(value);
  else if (Array.isArray(value)) value.forEach((v) => collect(v, out));
  else if (value && typeof value === "object") {
    for (const [key, v] of Object.entries(value)) {
      if (!IGNORED_KEYS.has(key)) collect(v, out);
    }
  }
}

export function buildEvidence(base: ProfessionalBase, extra: string[] = []): Evidence {
  const texts: string[] = [];
  collect(base, texts);
  texts.push(...extra.filter((t): t is string => typeof t === "string"));
  // A reviewed translation says the same as its original, so it backs the same
  // claims — but only while that original is still there. When the person
  // deletes or rewrites a text, its old translation stays stored until it is
  // cleaned up, and must not keep authorising what the person took out.
  const live = new Set(texts.map((t) => t.trim()));
  for (const [source, translated] of Object.entries(base.translations?.en ?? {})) {
    if (live.has(source.trim()) && typeof translated === "string") texts.push(translated);
  }

  const words = new Set<string>();
  const numbers = new Set<string>();
  for (const text of texts) {
    for (const raw of text.match(WORD) ?? []) {
      const word = plain(trimPunct(raw));
      if (!word) continue;
      words.add(word);
      // "CI/CD" and "end-to-end" also back their parts.
      word.split(/[/-]/).forEach((part) => part && words.add(part));
    }
    for (const n of text.match(NUMBER) ?? []) numbers.add(normalizeNumber(n));
  }
  return { words, numbers };
}

/** Exact word match (plus plural): "Java" must never authorise "JavaScript". */
export function backs(ev: Evidence, word: string): boolean {
  const w = plain(word);
  return ev.words.has(w) || ev.words.has(`${w}s`) || (w.endsWith("s") && ev.words.has(w.slice(0, -1)));
}

/** Figures, technologies and names in `text` that nothing in the evidence backs. */
export function unsupportedTerms(text: string, ev: Evidence): string[] {
  const found = new Set<string>();

  for (const n of text.match(NUMBER) ?? []) {
    if (!ev.numbers.has(normalizeNumber(n))) found.add(n);
  }

  for (const match of text.matchAll(WORD)) {
    const word = trimPunct(match[0]);
    if (/^[\d.,]+$/.test(word) || backs(ev, word)) continue;
    if (/[/-]/.test(word) && word.split(/[/-]/).every((part) => !part || backs(ev, part))) continue;

    const lower = plain(word);
    const sentenceStart = /(^|[.!?:•\n]\s*)$/.test(text.slice(0, match.index));
    const techShaped = /[+#]|\p{L}\d|\d\p{L}|\p{Ll}\p{Lu}|^\p{Lu}{2,}|\p{L}\.\p{L}/u.test(word);
    const properName = /^\p{Lu}/u.test(word) && !sentenceStart && !COMMON.has(lower);

    if (TECH.has(lower) || techShaped || properName) found.add(word);
  }
  return [...found];
}

export function inflationWords(text: string, ev: Evidence): string[] {
  const known = [...ev.words];
  return (text.match(WORD) ?? []).filter((raw) => {
    const w = plain(raw);
    const stem = w === "led" ? "led" : INFLATION.find((s) => w.startsWith(s));
    if (!stem) return false;
    return stem === "led" ? !ev.words.has("led") : !known.some((k) => k.startsWith(stem));
  });
}

/**
 * Posting keywords go into the exported file's metadata, where the user never
 * sees them. Only the ones the base really backs may be written there.
 */
export function supportedKeywords(keywords: string[], base: ProfessionalBase): string[] {
  const ev = buildEvidence(base);
  return keywords.filter((k) => {
    const words = k.match(WORD) ?? [];
    return words.length > 0 && words.every((w) => backs(ev, trimPunct(w)));
  });
}
