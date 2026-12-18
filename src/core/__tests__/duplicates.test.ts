/** Asking the AI whether a resembling entry is the same one: only titles go out, and a refusal changes nothing. */
import { describe, expect, it } from "vitest";
import { buildDuplicatePrompt, duplicatePairs, parseDuplicateAnswer, refineMatches } from "../import/duplicates";
import { matchCandidates } from "../import/importPlan";
import { buildDraft, ExtractedCvSchema } from "../import/cvImport";
import { buildDemoBase } from "../demo/demoData";

const draft = buildDraft(ExtractedCvSchema.parse({
  experiences: [
    { role: "QA Engineer", company: "Nubetech", startDate: "2023", achievements: ["Reduje la regresión un 90% en la cuenta de 5551234."] },
    { role: "Tester", company: "Globex", achievements: [] },
  ],
}), { fullName: "", email: "", phone: "", links: [] }, "QA Engineer Nubetech 2023 Tester Globex");

const base = buildDemoBase();
const matches = matchCandidates(base, draft.candidates);

describe("pares dudosos", () => {
  it("solo se consultan los parecidos, no los nuevos ni los idénticos", () => {
    const pairs = duplicatePairs(draft.candidates, matches);
    expect(pairs).toHaveLength(1);
    expect(pairs[0]).toMatchObject({ incoming: expect.stringContaining("Nubetech"), existing: expect.stringContaining("Nubetech SA") });
  });

  it("al modelo solo le llegan los títulos: ningún logro, cifra ni dato personal", () => {
    const sent = buildDuplicatePrompt(duplicatePairs(draft.candidates, matches)).map((m) => m.content).join("\n");
    expect(sent).not.toContain("5551234");
    expect(sent).not.toContain("90%");
    expect(sent).not.toContain(base.personal.email);
  });
});

describe("respuesta", () => {
  const key = draft.candidates[0].key;
  it("si dice que no es la misma, pasa a ser nueva", () => {
    expect(refineMatches(matches, new Map([[key, false]])).get(key)?.status).toBe("new");
  });
  it("si dice que sí, sigue siendo parecida", () => {
    expect(refineMatches(matches, new Map([[key, true]])).get(key)?.status).toBe("similar");
  });
  it("sin respuesta, nada cambia", () => {
    expect(refineMatches(matches, new Map()).get(key)).toEqual(matches.get(key));
  });
  it("una respuesta mal formada se ignora; una bien formada se lee", () => {
    expect(parseDuplicateAnswer({ nada: 1 }).size).toBe(0);
    expect(parseDuplicateAnswer({ results: [{ key: "a", same: false }, { key: "b", same: true }, { rara: 1 }] })).toEqual(new Map([["a", false], ["b", true]]));
  });
  it("no inventa claves que no se preguntaron", () => {
    expect(refineMatches(matches, new Map([["otra", false]])).has("otra")).toBe(false);
  });
});
