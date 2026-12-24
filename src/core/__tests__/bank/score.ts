/**
 * One yardstick for any engine, so "before" and "after" are measured the same
 * way. An engine only has to answer three questions; the score is computed here
 * from the hand-written expectations in people.ts and offers.ts.
 */
import { OFFERS, type Kind, type Offer, type Verdict } from "./offers";
import { PEOPLE, type Person, type Sentence } from "./people";

export type Outcome = "pasa" | "pregunta" | "frena";
/** `text` is whatever the engine shows for it plus the posting line it came from. */
export interface Reading { text: string; kind: Kind; verdict: Verdict }

export interface Engine {
  judge(person: Person, sentence: Sentence, kind: "true" | "false"): Outcome;
  read(person: Person, offer: Offer): Reading[];
  /** Achievements of the current job, in the order the CV shows them, without AI. */
  bullets(person: Person, offer: Offer): string[];
}

export function score(engine: Engine) {
  const detail: string[] = [];
  const out = {
    falsas: { total: 0, pasa: 0, pregunta: 0, frena: 0 },
    verdaderas: { total: 0, pasa: 0, pregunta: 0, frena: 0 },
    requisitos: { total: 0, vistos: 0, veredicto: 0, tipo: 0, falsoSi: 0 },
    primeraVineta: { total: 0, bien: 0 },
  };
  for (const person of PEOPLE) {
    for (const kind of ["false", "true"] as const) {
      const box = kind === "false" ? out.falsas : out.verdaderas;
      for (const s of person[kind]) {
        const o = engine.judge(person, s, kind);
        box.total += 1; box[o] += 1;
        if ((kind === "false" && o !== "frena") || (kind === "true" && o !== "pasa")) detail.push(`${person.id} ${kind === "false" ? "FALSA" : "VERDADERA"} ${o}: ${s.text}`);
      }
    }
  }
  for (const offer of OFFERS) {
    const person = PEOPLE.find((p) => p.id === offer.person)!;
    const got = engine.read(person, offer);
    for (const ask of offer.asks) {
      const hits = got.filter((g) => ask.find.test(g.text));
      const kinds = Array.isArray(ask.kind) ? ask.kind : [ask.kind];
      out.requisitos.total += 1;
      if (hits.length) out.requisitos.vistos += 1;
      const right = hits.some((h) => h.verdict === ask.verdict);
      if (right) out.requisitos.veredicto += 1;
      if (hits.some((h) => kinds.includes(h.kind))) out.requisitos.tipo += 1;
      // The costly mistake: telling the person they meet something they don't.
      if (ask.verdict !== "si" && hits.length && hits.every((h) => h.verdict === "si")) { out.requisitos.falsoSi += 1; detail.push(`${offer.id} FALSO SÍ ${ask.find}`); }
      if (!right || !hits.some((h) => kinds.includes(h.kind))) detail.push(`${offer.id} ${ask.find} esperaba ${ask.verdict}/${kinds} y dio ${hits.map((h) => `${h.verdict}/${h.kind}`).join(", ") || "nada"}`);
    }
    out.primeraVineta.total += 1;
    const first = engine.bullets(person, offer)[0] ?? "";
    if (offer.lead.test(first)) out.primeraVineta.bien += 1;
    else detail.push(`${offer.id} primera viñeta: ${first}`);
  }
  return { ...out, detail };
}
