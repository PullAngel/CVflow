/**
 * Is this posting worth an application? Answered on the device, without AI and
 * without spending quota: the person's own limits, signs that the posting is
 * not a real opening, and how much of what it names they can back.
 *
 * Everything comes from one table (core/match): requirement, proof, verdict.
 * Attitudes ("proactiva") are listed for the person to judge, never scored.
 */
import type { ApplicationKit, Preferences, ProfessionalBase, Profile } from "../domain/model";
import { buildResume } from "../tailor/buildResume";
import { TECH } from "../tailor/evidence";
import { isGate, tally, type Row } from "../match/matrix";
import { matchPosting } from "../match/posting";
import { namesOf } from "../match/requirements";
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

/** Both views of the same table: this one is the short summary the search uses to sort. */
export function fitFor(text: string, base: ProfessionalBase, profile: Profile, rows = matchPosting({ job: { rawText: text }, base, profile })): Fit {
  const asked = rows.filter((r) => r.req.area === "habilidad" || r.req.area === "idioma");
  // A skill found through one of its other names shows as the person calls it.
  const name = (r: Row) => {
    const skill = base.skills.find((s) => s.id === r.proof?.id && s.aliases.some((a) => mentions(r.req.term, a)));
    if (skill) return skill.name;
    if (r.req.area === "idioma") return r.req.term.split(" ")[0];
    return r.verdict !== "cumple" && TECH.has(plain(r.req.term)) ? plain(r.req.term) : r.req.term;
  };
  const uniq = (list: Row[]) => [...new Set(list.map(name))];
  const ok = asked.filter((r) => r.verdict === "cumple");
  const have = uniq(ok);
  const missing = uniq(asked.filter((r) => r.verdict === "no cumple"));

  const cv = toPlainText(buildResume(base, profile));
  const hidden = uniq(ok.filter((r) => r.req.area === "habilidad"
    && ![...namesOf(r.req), r.proof?.text ?? ""].some((n) => n && mentions(cv, n))));
  const unread = rows.filter((r) => r.req.area === "personal").map((r) => r.req.quote);

  const total = have.length + missing.length;
  return { score: total ? Math.round((have.length / total) * 100) : null, have, hidden, missing, unread };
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
  text: string, company: string, prefs: Preferences, rows: Row[],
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

  // Years in what the posting asks about, not years of any work.
  for (const r of rows) if (r.req.area === "años" && r.verdict === "no cumple") out.push(r.note);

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
  preferences: Preferences; today?: Date; kit?: ApplicationKit;
}) {
  const { text, company, base, profile, preferences, kit, today = new Date() } = input;
  const rows = matchPosting({ job: { rawText: text }, base, profile, kit, today });
  return {
    rows,
    /** What can leave someone out before anyone reads the CV. Years go with the limits. */
    gates: rows.filter((r) => isGate(r) && r.req.area !== "años" && r.verdict !== "cumple"),
    count: tally(rows),
    fit: fitFor(text, base, profile, rows),
    limits: limitsFor(text, company, preferences, rows),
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
