/**
 * Is this posting worth an application? Answered on the device, without AI and
 * without spending quota: the person's own limits, signs that the posting is
 * not a real opening, and how much of what it names they can back.
 *
 * It is a word match, and the screen says so. Requirement lines it cannot turn
 * into terms are listed for the person to judge instead of being ignored.
 */
import type { Preferences, ProfessionalBase, Profile } from "../domain/model";
import { buildResume } from "../tailor/buildResume";
import { backs, buildEvidence, TECH, unsupportedTerms } from "../tailor/evidence";
import { requirementsOf } from "./requirements";
import { monthsWorked } from "../kit/answers";
import { toPlainText } from "../export/text";

const plain = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Whole term only: "Java" is not in "JavaScript", "C" is not in "C++". */
function mentions(text: string, term: string): boolean {
  const t = plain(term.trim());
  return Boolean(t) && new RegExp(`(?<![\\p{L}\\p{N}])${escape(t)}s?(?![\\p{L}\\p{N}+#])`, "u").test(plain(text));
}

/* ----------------------------------- fit ---------------------------------- */

export interface Fit {
  /** 0–100, or null when the posting names nothing recognisable. */
  score: number | null;
  have: string[];
  /** In the base, but this profile's CV does not show it. */
  hidden: string[];
  missing: string[];
  /** Requirement lines that could not be judged; the score ignores them. */
  unread: string[];
}

export function fitFor(text: string, base: ProfessionalBase, profile: Profile): Fit {
  const own = [
    ...base.skills.map((s) => ({ name: s.name.trim(), terms: [s.name, ...s.aliases] })),
    ...[...base.experiences, ...base.projects].flatMap((e) => e.technologies)
      .map((t) => ({ name: t.trim(), terms: [t] })),
  ];
  // Tools named only inside achievements or the summary count too.
  const written = [
    base.personal.summary,
    ...base.experiences.flatMap((e) => [e.summary, ...e.achievements.map((a) => a.text)]),
    ...base.projects.map((p) => p.description),
  ].join("\n");
  for (const word of TECH) if (mentions(written, word)) own.push({ name: word, terms: [word] });

  const matched = new Map<string, string[]>();
  for (const { name, terms } of own) {
    if (!matched.has(plain(name)) && terms.some((t) => mentions(text, t))) matched.set(plain(name), [name, ...terms]);
  }
  const have = [...matched.values()].map(([name]) => name);
  // A TECH word found in prose takes the spelling the posting uses.
  const shown = have.map((name) => (TECH.has(name) ? text.match(new RegExp(escape(name), "i"))?.[0] ?? name : name));

  const evidence = buildEvidence(base);
  const missing = [...TECH].filter((word) =>
    mentions(text, word) && unsupportedTerms(word, evidence).length > 0 &&
    ![...matched.values()].some((terms) => terms.some((t) => mentions(t, word))));

  const cv = toPlainText(buildResume(base, profile));
  const hidden = [...matched.values()].filter((terms) => !terms.some((t) => mentions(cv, t))).map(([name]) => name);

  // The posting's own words, for what neither list above knows about.
  const requirements = requirementsOf(text);
  const counted = () => [...matched.values()].flat().concat(missing);
  for (const term of requirements.flatMap((r) => r.terms)) {
    if (counted().some((known) => mentions(term, known) || mentions(known, term))) continue;
    const words = term.split(/\s+/).filter((w) => w.length > 2);
    if (words.length && words.every((w) => backs(evidence, w))) {
      matched.set(plain(term), [term]);
      shown.push(term);
    } else missing.push(term);
  }
  const unread = requirements
    .filter((r) => !r.terms.length && !counted().some((known) => mentions(r.line, known)))
    .map((r) => r.line);

  const total = shown.length + missing.length;
  return { score: total ? Math.round((shown.length / total) * 100) : null, have: shown, hidden, missing, unread };
}

/* --------------------------------- limits --------------------------------- */

const MODES = {
  remote: { label: "remoto", said: /\bremot[oe]|home office|teletrabajo/ },
  hybrid: { label: "híbrido", said: /hibrid|\bhybrid/ },
  onsite: { label: "presencial", said: /presencial|\bon-?site\b|in-office/ },
} as const;

const LEVELS = {
  lead: { label: "lead", said: /\blead\b|\blider\b/ },
  semi: { label: "semi senior", said: /semi[ -]?senior|\bssr\b/ },
  senior: { label: "senior", said: /\bsenior\b|\bsr\b/ },
  junior: { label: "junior", said: /\bjunior\b|\bjr\b|trainee/ },
} as const;

/** Every amount the posting states, with its currency. */
function salaries(text: string) {
  const money = "(\\d{1,3}(?:[.,]\\d{3})+|\\d{3,})";
  const found: { value: number; currency: "ARS" | "USD"; raw: string }[] = [];
  const add = (raw: string, currency: string, amount: string) =>
    found.push({ raw, value: Number(amount.replace(/[.,]/g, "")), currency: /usd|u\$s|us\$/i.test(currency) ? "USD" : "ARS" });
  for (const m of text.matchAll(new RegExp(`(usd|u\\$s|us\\$|ars|\\$)\\s?${money}`, "gi"))) add(m[0], m[1], m[2]);
  for (const m of text.matchAll(new RegExp(`${money}\\s?(usd|ars)\\b`, "gi"))) add(m[0], m[2], m[1]);
  return found;
}

function limitsFor(
  text: string, company: string, base: ProfessionalBase, prefs: Preferences, today: Date,
): string[] {
  const out: string[] = [];
  const body = plain(text);

  const banned = prefs.excludedCompanies.find((c) => mentions(`${company}\n${text}`, c));
  if (banned) out.push(`Es de ${banned}, una empresa que marcaste para evitar.`);

  const tech = prefs.excludedTech.filter((t) => mentions(text, t));
  if (tech.length) out.push(`Pide ${tech.join(", ")}, que no quieres.`);

  const modes = (Object.keys(MODES) as (keyof typeof MODES)[]).filter((m) => MODES[m].said.test(body));
  // "Híbrido, 2 días presencial" is a hybrid job, not an on-site one.
  const offered = modes.includes("hybrid") ? ["hybrid" as const] : modes;
  if (prefs.modes.length && offered.length && !offered.some((m) => prefs.modes.includes(m))) {
    out.push(`La modalidad es ${offered.map((m) => MODES[m].label).join(" o ")}.`);
  }

  // Only the title area: "reportarás al líder" further down is not the level.
  let head = body.slice(0, 200);
  const levels = (Object.keys(LEVELS) as (keyof typeof LEVELS)[]).filter((level) => {
    const hit = LEVELS[level].said.test(head);
    head = head.replace(new RegExp(LEVELS[level].said, "g"), " ");
    return hit;
  });
  if (prefs.seniority.length && levels.length && !levels.some((l) => prefs.seniority.includes(l))) {
    out.push(`Busca nivel ${levels.map((l) => LEVELS[l].label).join(" o ")}.`);
  }

  const min = Number(prefs.minSalary.amount.replace(/\D/g, ""));
  const stated = salaries(text).filter((s) => s.currency === prefs.minSalary.currency);
  if (min && stated.length && Math.max(...stated.map((s) => s.value)) < min) {
    out.push(`Ofrece ${stated.map((s) => s.raw).join(" a ")}, por debajo de tu mínimo.`);
  }

  const years = Number(/(\d{1,2})\s*\+?\s*(?:anos|years)[^.\n]{0,30}experien/.exec(body)?.[1] ?? 0);
  const mine = Math.floor(monthsWorked(base, today) / 12);
  if (years > mine) out.push(`Pide ${years} años de experiencia; la tuya suma ${mine}.`);

  return out;
}

/* --------------------------------- signals -------------------------------- */

/**
 * What job seekers in Resume Genius' 2026 survey found suspicious, limited to
 * what a text match can see (not grammar, nor AI-written or too-good offers).
 */
function signalsFor(text: string, company: string): string[] {
  const body = plain(text);
  const out: string[] = [];
  if (!salaries(text).length) out.push("No dice el sueldo.");
  if (!company.trim() && /importante empresa|empresa (?:lider|confidencial)|confidential|our client\b/.test(body)) {
    out.push("No dice claramente qué empresa es.");
  }
  if (/\b(?:dni|cuil|cbu|pasaporte)\b|cuenta bancaria|datos bancarios|tarjeta de credito|pago inicial|inversion inicial|bank account/.test(body)) {
    out.push("Pide datos personales o dinero antes de contratar.");
  }
  if (/whats ?app|telegram/.test(body)) out.push("Lleva la conversación fuera del portal (WhatsApp o Telegram).");
  return out;
}

export function triage(input: {
  text: string; company: string; base: ProfessionalBase; profile: Profile;
  preferences: Preferences; today?: Date;
}) {
  const { text, company, base, profile, preferences, today = new Date() } = input;
  return {
    fit: fitFor(text, base, profile),
    limits: limitsFor(text, company, base, preferences, today),
    signals: signalsFor(text, company),
  };
}

/* ------------------------------ shared from phone ------------------------- */

/** What Android's share sheet sends; the link may come inside the text. */
export function sharedJob(search: string): { rawText: string; url: string } | null {
  const params = new URLSearchParams(search);
  const [title, text, link] = ["title", "text", "url"].map((k) => params.get(k)?.trim() ?? "");
  if (!title && !text && !link) return null;
  const url = link || (text.match(/https?:\/\/\S+/)?.[0] ?? "");
  return { rawText: [title, text].filter(Boolean).join("\n") || url, url };
}
