/** Importing a CV: what is new, what is already there, where it goes, and that nothing existing is lost. */
import { describe, expect, it } from "vitest";
import { buildDraft, ExtractedCvSchema } from "../import/cvImport";
import { applyImport, defaultDecisions, matchCandidates, type ImportPlan } from "../import/importPlan";
import { buildDemoBase, buildDemoProfiles } from "../demo/demoData";
import { buildResume } from "../tailor/buildResume";
import { addPhoto } from "../photo";
import { pngOf } from "./fixtures";

const NOBODY = { fullName: "", email: "", phone: "", links: [] };
const TEXT = "Nubetech SA QA Engineer Ssr Playwright Cypress Globex Tester Kubernetes SQL Postman Retail Andino QA Analyst Universidad Tecnológica Nacional Tecnicatura";
const draftOf = (extracted: object) => buildDraft(ExtractedCvSchema.parse(extracted), NOBODY, TEXT);
const keysOf = (d: ReturnType<typeof draftOf>) => new Set(d.candidates.map((c) => c.key));
const plan = (d: ReturnType<typeof draftOf>, extra: Partial<ImportPlan> = {}): ImportPlan => ({
  decisions: defaultDecisions(matchCandidates(buildDemoBase(), d.candidates)),
  destination: { kind: "general" }, replacePersonal: false, ...extra,
});

describe("qué ya está", () => {
  const d = draftOf({
    experiences: [
      { role: "QA Engineer Ssr", company: "Nubetech SA", achievements: ["Probé con Playwright"] },
      { role: "QA Engineer", company: "Nubetech", achievements: [] },
      { role: "Tester", company: "Globex", achievements: [] },
    ],
    skills: [{ name: "SQL" }, { name: "Kubernetes" }],
  });
  const matches = matchCandidates(buildDemoBase(), d.candidates);
  const byTitle = (t: string) => matches.get(d.candidates.find((c) => c.title.startsWith(t))!.key)!;

  it("la misma experiencia es igual; con otro nombre de puesto o empresa, parecida; sin relación, nueva", () => {
    expect(byTitle("QA Engineer Ssr").status).toBe("same");
    expect(byTitle("QA Engineer —").status).toBe("similar");
    expect(byTitle("Tester").status).toBe("new");
  });

  it("sabe cuál es la que ya tenías", () => {
    expect(byTitle("QA Engineer Ssr").existingTitle).toMatch(/Nubetech/);
  });

  it("una habilidad repetida es igual aunque cambie mayúsculas o tildes", () => {
    expect(byTitle("SQL").status).toBe("same");
    expect(byTitle("Kubernetes").status).toBe("new");
  });

  it("por defecto: lo nuevo se agrega, lo igual se omite, lo parecido se completa", () => {
    const dec = defaultDecisions(matches);
    expect(dec.get(d.candidates.find((c) => c.title.startsWith("Tester"))!.key)).toBe("add");
    expect(dec.get(d.candidates.find((c) => c.title.startsWith("QA Engineer Ssr"))!.key)).toBe("skip");
    expect(dec.get(d.candidates.find((c) => c.title.startsWith("QA Engineer —"))!.key)).toBe("merge");
  });
});

describe("importar al perfil general", () => {
  it("agrega lo nuevo y no pierde nada de lo que había", () => {
    const base = buildDemoBase();
    const d = draftOf({ experiences: [{ role: "Tester", company: "Globex", achievements: ["Probé Kubernetes."] }] });
    const out = applyImport(base, buildDemoProfiles(), d, plan(d));
    expect(out.base.experiences).toHaveLength(base.experiences.length + 1);
    for (const e of base.experiences) expect(out.base.experiences.some((x) => x.id === e.id && x.role === e.role)).toBe(true);
    expect(out.base.personal.fullName).toBe(base.personal.fullName);
  });

  it("completar una experiencia parecida suma logros nuevos sin duplicar ni pisar los que había", () => {
    const base = buildDemoBase();
    const had = base.experiences[0].achievements.map((a) => a.text);
    const d = draftOf({ experiences: [{ role: "QA Engineer", company: "Nubetech", achievements: [had[0], "Integré Cypress."], technologies: ["Cypress"] }] });
    const out = applyImport(base, buildDemoProfiles(), d, plan(d));
    const e = out.base.experiences.find((x) => x.id === base.experiences[0].id)!;
    expect(out.base.experiences).toHaveLength(base.experiences.length);
    expect(e.role).toBe(base.experiences[0].role);
    expect(e.achievements.map((a) => a.text)).toEqual([...had, "Integré Cypress."]);
    expect(e.technologies).toContain("Cypress");
    expect(e.technologies).toContain("Playwright");
  });

  it("lo que la persona marcó como omitir no entra", () => {
    const d = draftOf({ experiences: [{ role: "Tester", company: "Globex", achievements: [] }] });
    const decisions = new Map([...keysOf(d)].map((k) => [k, "skip" as const]));
    expect(applyImport(buildDemoBase(), [], d, plan(d, { decisions })).base.experiences).toHaveLength(buildDemoBase().experiences.length);
  });

  it("no cambia los datos personales ni la foto si no se pidió", () => {
    const base = { ...buildDemoBase() };
    base.personal = addPhoto(base.personal, pngOf(70, 70), "Mía");
    const d = { ...draftOf({ experiences: [] }), headline: "Otro titular" };
    const out = applyImport(base, [], d, plan(d, { photo: pngOf(70, 70, [1, 2, 3]) }));
    expect(out.base.personal.headline).toBe(base.personal.headline);
    expect(out.base.personal.photo).toBe(base.personal.photo);
    expect(out.base.personal.photos).toHaveLength(2);
  });
});

describe("importar a un solo perfil", () => {
  const profiles = buildDemoProfiles();
  const d = draftOf({ experiences: [{ role: "Tester", company: "Globex", achievements: ["Probé Kubernetes."] }], skills: [{ name: "Kubernetes" }] });

  it("lo nuevo aparece en ese perfil y en ningún otro", () => {
    const out = applyImport(buildDemoBase(), profiles, d, plan(d, { destination: { kind: "profile", profileId: profiles[0].id } }));
    const text = (id: string) => JSON.stringify(buildResume(out.base, out.profiles.find((p) => p.id === id)!));
    expect(text(profiles[0].id)).toContain("Globex");
    expect(text(profiles[0].id)).toContain("Kubernetes");
    expect(text(profiles[1].id)).not.toContain("Globex");
    expect(text(profiles[1].id)).not.toContain("Kubernetes");
  });

  it("no toca la Base personal: el titular de la persona queda; el del CV va al perfil", () => {
    const d2 = { ...d, headline: "Tester de infraestructura" };
    const base = buildDemoBase();
    const out = applyImport(base, profiles, d2, plan(d2, { destination: { kind: "profile", profileId: profiles[0].id }, replacePersonal: true }));
    expect(out.base.personal.headline).toBe(base.personal.headline);
  });

  it("los perfiles que no eran el elegido no cambian en nada más", () => {
    const base = buildDemoBase();
    const out = applyImport(base, profiles, d, plan(d, { destination: { kind: "profile", profileId: profiles[0].id } }));
    const before = buildResume(base, profiles[1]);
    const after = buildResume(out.base, out.profiles.find((p) => p.id === profiles[1].id)!);
    expect(after.sections.map((s) => s.items.map((i) => i.id))).toEqual(before.sections.map((s) => s.items.map((i) => i.id)));
  });
});

describe("importar a un perfil nuevo", () => {
  const d = draftOf({ experiences: [{ role: "Tester", company: "Globex", achievements: ["Probé Kubernetes."] }] });

  it("crea el perfil y lo deja usando solo lo del CV si así se pide", () => {
    const out = applyImport(buildDemoBase(), buildDemoProfiles(), d, plan(d, { destination: { kind: "new-profile", name: "Infra", onlyThis: true } }));
    const created = out.profiles.find((p) => p.name === "Infra")!;
    const cv = buildResume(out.base, created);
    const exp = cv.sections.find((s) => s.sectionId === "experience")!.items;
    expect(exp.map((i) => i.title)).toEqual(expect.arrayContaining([expect.stringContaining("Globex")]));
    expect(exp).toHaveLength(1);
    expect(out.newProfileId).toBe(created.id);
  });

  it("sin «solo lo del CV», el perfil nuevo ve también el resto de la Base", () => {
    const out = applyImport(buildDemoBase(), buildDemoProfiles(), d, plan(d, { destination: { kind: "new-profile", name: "Infra", onlyThis: false } }));
    const cv = buildResume(out.base, out.profiles.find((p) => p.name === "Infra")!);
    expect(cv.sections.find((s) => s.sectionId === "experience")!.items.length).toBeGreaterThan(1);
  });

  it("los perfiles que ya existían no ven lo nuevo", () => {
    const out = applyImport(buildDemoBase(), buildDemoProfiles(), d, plan(d, { destination: { kind: "new-profile", name: "Infra", onlyThis: true } }));
    for (const p of out.profiles.filter((x) => x.name !== "Infra")) expect(JSON.stringify(buildResume(out.base, p))).not.toContain("Globex");
  });
});
