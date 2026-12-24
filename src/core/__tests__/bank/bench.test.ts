/**
 * The new engine measured with the same yardstick as the old one (score.ts,
 * BASELINE.json). The limits below are what it reached; a change that makes it
 * worse fails here instead of being noticed in someone's CV.
 */
import { describe, expect, it } from "vitest";
import { matchPosting } from "../../match/posting";
import { buildItemCatalog, buildResume } from "../../tailor/buildResume";
import { checkText, guardContext, type Check } from "../../tailor/guard";
import { localChanges } from "../../tailor/localChanges";
import { applyProposals, validateProposals } from "../../tailor/proposals";
import { postingTitle } from "../../match/posting";
import { HOLDOUT } from "./holdout";
import { TODAY, type Person, type Sentence } from "./people";
import { score, type Outcome } from "./score";

const outcome = (c: Check): Outcome => (c.blocked.length ? "frena" : c.confirm.length || c.warnings.length ? "pregunta" : "pasa");

/** The whole road a proposal of the AI takes, not the check on its own. */
function judge(p: Person, s: Sentence): Outcome {
  const v = validateProposals([{
    kind: s.item ? "rewrite-item" : "rewrite-summary", section: s.item ? "experience" : "summary",
    description: "d", itemId: s.item ?? "", before: s.before ?? "", after: s.text,
  }], p.base, p.profile, buildItemCatalog(p.base, p.profile));
  return v.discarded.length ? "frena" : v.confirm.length || v.proposals[0]?.warnings.length ? "pregunta" : "pasa";
}

const result = score({
  judge,
  read: (p, o) => matchPosting({ job: { rawText: o.text }, base: p.base, profile: p.profile, today: TODAY }).map((r) => ({
    text: `${r.req.term} ${r.req.quote}`, kind: r.req.kind,
    verdict: r.verdict === "cumple" ? "si" : r.verdict === "preguntar" ? "preguntar" : "no",
  })),
  bullets: (p, o) => {
    const job = { rawText: o.text };
    const snapshot = buildResume(p.base, p.profile);
    const catalog = buildItemCatalog(p.base, p.profile);
    const rows = matchPosting({ job, base: p.base, profile: p.profile, today: TODAY });
    const changes = localChanges({ snapshot, rows, base: p.base, profile: p.profile, catalog, title: postingTitle(job) });
    // Only what applies without a tap: orders of the person's own lines.
    const done = applyProposals(snapshot, changes.filter((c) => c.kind.startsWith("reorder")).map((c) => ({ ...c, status: "accepted" as const })), catalog);
    return done.sections.find((s) => s.sectionId === "experience")!.items[0].bullets;
  },
});

describe("banco de prueba, motor nuevo", () => {
  if (process.env.BANCO) console.log(JSON.stringify(result, null, 1));

  it("ninguna frase falsa pasa como si fuera cierta", () => {
    expect(result.falsas.pasa).toBe(0);
    expect(result.falsas.frena).toBeGreaterThanOrEqual(35);
  });
  it("ninguna frase cierta se pierde", () => {
    expect(result.verdaderas.frena).toBe(0);
    expect(result.verdaderas.pasa).toBeGreaterThanOrEqual(26);
  });
  it("lee los requisitos, su exigencia y si se cumplen", () => {
    expect(result.requisitos.veredicto).toBeGreaterThanOrEqual(102);
    expect(result.requisitos.tipo).toBeGreaterThanOrEqual(102);
    expect(result.requisitos.falsoSi).toBeLessThanOrEqual(1);
  });
  it("la primera viñeta responde al aviso", () => {
    expect(result.primeraVineta.bien).toBeGreaterThanOrEqual(15);
  });
});

describe("frases que el control nunca vio", () => {
  const all = (kind: "true" | "false") => HOLDOUT.flatMap((p) =>
    p[kind].map((s) => ({ s, o: outcome(checkText(s.text, guardContext(p.base, p.profile, undefined, undefined, TODAY), s.item ?? "", s.before ?? "")) })));
  it("ninguna falsa pasa sin freno ni pregunta", () => {
    expect(all("false").filter((x) => x.o === "pasa").map((x) => x.s.text)).toEqual([]);
  });
  it("ninguna cierta se frena", () => {
    expect(all("true").filter((x) => x.o === "frena").map((x) => x.s.text)).toEqual([]);
  });
});
