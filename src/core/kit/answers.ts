/**
 * The answer bank: screening questions a person answers once and copies many
 * times. It lives outside the Professional Base on purpose: it holds salary
 * expectations and the like, so it is never part of what the AI receives and
 * never counts as evidence. The one exception is deliberate and visible:
 * answers saved from the AI's own questions are prefilled when it asks again.
 */
import { ApplicationKitSchema, id, type Answer, type ApplicationKit, type ProfessionalBase } from "../domain/model";
import { yearsAnswer } from "../match/years";

const QUESTIONS: [string, string][] = [
  ["salary-ars", "Pretensión salarial bruta mensual en ARS"],
  ["salary-usd", "Pretensión salarial en USD"],
  ["mode", "Modalidad que buscas (remoto, híbrido, presencial)"],
  ["contract", "¿Relación de dependencia o monotributo?"],
  ["english", "Nivel de inglés"],
  ["zone", "Zona donde vives"],
  ["start", "¿Cuándo puedes empezar?"],
  ["years", "Años de experiencia"],
  // What filters people out before anyone reads the CV. Compared on the device
  // with each posting and never sent to the AI.
  ["permit", "¿Tienes permiso para trabajar en el país del aviso?"],
  ["shifts", "¿Puedes con turnos rotativos, noches o guardias?"],
  ["mobility", "¿Tienes movilidad propia o disponibilidad para viajar?"],
  ["why", "¿Por qué te interesa el puesto?"],
];

export const defaultKit = (): ApplicationKit => ApplicationKitSchema.parse({
  answers: QUESTIONS.map(([key, question]) => ({ id: key, question })),
});

/** A bank saved before a question existed gets it, empty, and loses nothing. */
export function withNewQuestions(kit: ApplicationKit): ApplicationKit {
  const known = new Set(kit.answers.map((a) => a.id));
  const fresh = defaultKit().answers.filter((a) => ["permit", "shifts", "mobility"].includes(a.id) && !known.has(a.id));
  return fresh.length ? { ...kit, answers: [...kit.answers, ...fresh] } : kit;
}

/** What to paste for a profile: its variant, or the general answer. */
export function answerFor(a: Answer, profileId: string): { short: string; long: string } {
  const own = a.byProfile[profileId];
  return { short: own?.short || a.short, long: own?.long || a.long };
}

/** `profileId` "" edits the general answer. */
export function editAnswer(a: Answer, profileId: string, patch: { short?: string; long?: string }): Answer {
  if (!profileId) return { ...a, ...patch };
  const next = { short: a.byProfile[profileId]?.short ?? "", long: a.byProfile[profileId]?.long ?? "", ...patch };
  const byProfile = { ...a.byProfile, [profileId]: next };
  if (!next.short && !next.long) delete byProfile[profileId];
  return { ...a, byProfile };
}

/** What the base already says, offered for the person to confirm. */
export function suggestedAnswers(base: ProfessionalBase, today = new Date()): Record<string, string> {
  const english = base.languages.find((l) => /ingl|english/i.test(l.name));
  const { amount, currency } = base.salary;
  const out: Record<string, string> = {
    zone: base.personal.location,
    start: base.availability,
    english: english?.cefr ?? "",
    years: yearsAnswer(base, today),
  };
  if (amount && /^(ars|usd)$/i.test(currency)) out[`salary-${currency.toLowerCase()}`] = `${amount} ${currency.toUpperCase()}`;
  return Object.fromEntries(Object.entries(out).filter(([, v]) => v));
}

/* ------------------------ answers to the AI's questions ------------------- */

/** The same question is worded with slightly different punctuation each time. */
const same = (text: string) =>
  text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

const findAsked = (kit: ApplicationKit, question: string) =>
  kit.answers.findIndex((a) => a.asked && same(a.question) === same(question));

/**
 * What to prefill when the AI asks again. Only answers that were saved from
 * its own questions: what was typed into the bank by hand (salary among it)
 * must never find its way back to the AI.
 */
export function recallAnswers(kit: ApplicationKit, questions: string[], profileId: string): string[] {
  return questions.map((question) => {
    const found = kit.answers[findAsked(kit, question)];
    if (!found) return "";
    const { short, long } = answerFor(found, profileId);
    return short || long;
  });
}

export function rememberAnswers(
  kit: ApplicationKit, pairs: { question: string; answer: string }[], profileId: string,
): ApplicationKit {
  const answers = [...kit.answers];
  for (const { question, answer } of pairs) {
    const text = answer.trim();
    if (!text) continue;
    // A sentence or two is what form fields take; anything longer is "long".
    const patch = text.length <= 150 ? { short: text, long: "" } : { short: "", long: text };
    const i = findAsked({ ...kit, answers }, question);
    if (i < 0) {
      answers.push({ id: id(), question: question.trim(), byProfile: {}, asked: true, ...patch });
    } else {
      const variant = Boolean(answers[i].byProfile[profileId]);
      answers[i] = editAnswer(answers[i], variant ? profileId : "", patch);
    }
  }
  return { ...kit, answers };
}

/* ----------------------------- for one posting ---------------------------- */

/** Words in a posting that mean it will ask a given default question. */
const ASKS: Record<string, RegExp> = {
  "salary-ars": /pretensi|salari|sueldo|remuneraci|salary/i,
  "salary-usd": /pretensi|salari|sueldo|remuneraci|salary/i,
  mode: /remot|h[ií]brid|hybrid|presencial|on-?site/i,
  contract: /monotributo|relaci[oó]n de dependencia|contractor|freelance/i,
  english: /ingl[eé]s|english/i,
  zone: /zona|ubicaci[oó]n|resid|location/i,
  start: /incorporaci[oó]n|disponibilidad|inmediat|start date|availability/i,
  years: /años de experiencia|years of experience/i,
  permit: /permiso de trabajo|visa|work permit|authorized to work/i,
  shifts: /turno|guardia|noche|24 ?[x/] ?7|rotativ|fines? de semana|shift/i,
  mobility: /movilidad|viajar|travel/i,
  why: /por qu[eé]|motivaci|why /i,
};

/** Answered questions, those the posting mentions first. */
export function relevantAnswers(kit: ApplicationKit, posting: string, profileId: string) {
  return kit.answers
    .map((a) => ({ id: a.id, question: a.question, ...answerFor(a, profileId), asked: Boolean(ASKS[a.id]?.test(posting)) }))
    .filter((a) => a.short || a.long)
    .sort((a, b) => Number(b.asked) - Number(a.asked));
}
