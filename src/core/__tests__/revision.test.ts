/**
 * Fallos encontrados en la revisión del 2026-12-18 (commits ac9e7f8…f048c8b).
 * Cada prueba falla con el código anterior a su arreglo.
 */
import { describe, expect, it } from "vitest";
import { buildDemoBase, buildDemoProfiles } from "../demo/demoData";
import { buildDraft, ExtractedCvSchema } from "../import/cvImport";
import { applyImport, type ImportPlan } from "../import/importPlan";
import { buildResume } from "../tailor/buildResume";
import { validateProposals } from "../tailor/proposals";
import { missingTranslations, toEnglish, translatableTexts, withTranslations } from "../i18n/english";

const english = () => buildDemoProfiles().find((p) => p.rules.language === "en")!;
const spanish = () => buildDemoProfiles().find((p) => p.rules.language === "es")!;

describe("traducciones huérfanas y el control anti-invención", () => {
  const proposal = [{ kind: "rewrite-summary", section: "summary", itemId: "summary", description: "Resumen",
    after: "Ran Kubernetes clusters for the payments team." }];

  it("una traducción viva respalda lo que dice (control: sin ella, Kubernetes se descarta)", () => {
    const base0 = buildDemoBase();
    expect(validateProposals(proposal, base0, english()).discarded).toHaveLength(1);
    const ach = base0.experiences[0].achievements[0];
    ach.text = "Administré clusters de Kubernetes del equipo de pagos.";
    const base = withTranslations(base0, [{ source: ach.text, text: "Ran Kubernetes clusters for the payments team." }]);
    expect(validateProposals(proposal, base, english()).discarded).toHaveLength(0);
  });

  it("si la persona borra el texto original, su traducción ya no respalda nada", () => {
    const base0 = buildDemoBase();
    const ach = base0.experiences[0].achievements[0];
    ach.text = "Administré clusters de Kubernetes del equipo de pagos.";
    let base = withTranslations(base0, [{ source: ach.text, text: "Ran Kubernetes clusters for the payments team." }]);
    // La persona corrige su Base: nunca usó Kubernetes.
    base = { ...base, experiences: base.experiences.map((e, i) => i === 0
      ? { ...e, achievements: e.achievements.filter((a) => a.id !== ach.id) } : e) };
    expect(validateProposals(proposal, base, english()).discarded).toHaveLength(1);
  });
});

describe("traducciones: claves raras", () => {
  it("un texto llamado como una propiedad de objeto no se traduce solo ni rompe la cuenta", () => {
    const base = buildDemoBase();
    base.interests = ["constructor", "toString"];
    expect(toEnglish(base, "constructor")).toBe("constructor");
    expect(toEnglish(base, "toString")).toBe("toString");
    const missing = missingTranslations(base, [english()]).map((t) => t.source);
    expect(missing).toContain("constructor");
    expect(missing).toContain("toString");
  });

  it("guardar una traducción para «__proto__» no cambia el prototipo ni se pierde", () => {
    const base = withTranslations(buildDemoBase(), [{ source: "__proto__", text: "x" }]);
    expect(Object.getPrototypeOf(base.translations.en)).toBe(Object.prototype);
    expect(({} as Record<string, unknown>).x).toBeUndefined();
  });
});

describe("cuántas traducciones faltan", () => {
  it("los textos propios de un perfil en español no se cuentan ni se mandan a traducir", () => {
    const base = buildDemoBase();
    const es = { ...spanish(), rules: { ...spanish().rules, summaryOverride: "Resumen solo para el perfil en español." } };
    const en = english();
    expect(translatableTexts(base, [es, en]).some((t) => t.source === "Resumen solo para el perfil en español.")).toBe(false);
    expect(missingTranslations(base, [es, en]).some((t) => t.source === "Resumen solo para el perfil en español.")).toBe(false);
  });

  it("los textos propios de un perfil en inglés sí se cuentan", () => {
    const base = buildDemoBase();
    const en = { ...english(), rules: { ...english().rules, summaryOverride: "Resumen del perfil en inglés." } };
    expect(missingTranslations(base, [en]).some((t) => t.source === "Resumen del perfil en inglés.")).toBe(true);
  });
});

describe("importar un CV a un solo perfil", () => {
  const SOURCE = "QA Engineer Ssr Nubetech SA Monté pipelines con Kubernetes Tester de infraestructura " +
    "Reduje el tiempo de regresión de 3 días a 6 horas automatizando 220 casos críticos con Playwright y TypeScript.";
  const draftOf = (extracted: object, extra: object = {}) => ({
    ...buildDraft(ExtractedCvSchema.parse(extracted), { fullName: "", email: "", phone: "", links: [] }, SOURCE), ...extra,
  });
  const merging = (d: ReturnType<typeof draftOf>, destination: ImportPlan["destination"]): ImportPlan => ({
    decisions: new Map(d.candidates.map((c) => [c.key, "merge" as const])), destination, replacePersonal: false,
  });
  const cvText = (out: ReturnType<typeof applyImport>, id: string) => JSON.stringify(buildResume(out.base, out.profiles.find((p) => p.id === id)!));

  it("un logro nuevo que se suma a una experiencia que ya estaba no aparece en los otros perfiles", () => {
    const profiles = buildDemoProfiles();
    const d = draftOf({ experiences: [{ role: "QA Engineer Ssr", company: "Nubetech SA", achievements: ["Monté pipelines con Kubernetes"] }] });
    const out = applyImport(buildDemoBase(), profiles, d, merging(d, { kind: "profile", profileId: profiles[0].id }));
    expect(cvText(out, profiles[0].id)).toContain("Monté pipelines con Kubernetes");
    expect(cvText(out, profiles[1].id)).not.toContain("Monté pipelines con Kubernetes");
  });

  it("con la Base sin titular ni resumen, el del CV va al perfil elegido y no a los demás", () => {
    const profiles = buildDemoProfiles();
    const base = buildDemoBase();
    base.personal.headline = "";
    base.personal.summary = "";
    const d = draftOf({ experiences: [] }, { headline: "Tester de infraestructura", summary: "Resumen del CV de infraestructura." });
    const out = applyImport(base, profiles, d, merging(d, { kind: "profile", profileId: profiles[0].id }));
    expect(cvText(out, profiles[0].id)).toContain("Tester de infraestructura");
    expect(cvText(out, profiles[1].id)).not.toContain("Tester de infraestructura");
    expect(cvText(out, profiles[1].id)).not.toContain("Resumen del CV de infraestructura.");
  });

  it("al perfil general, con la Base sin titular, el titular del CV sí va a la Base", () => {
    const base = buildDemoBase();
    base.personal.headline = "";
    const d = draftOf({ experiences: [] }, { headline: "Tester de infraestructura" });
    const out = applyImport(base, buildDemoProfiles(), d, merging(d, { kind: "general" }));
    expect(out.base.personal.headline).toBe("Tester de infraestructura");
  });

  it("perfil nuevo «solo lo del CV»: un logro del CV que ya estaba en la Base igual aparece", () => {
    const d = draftOf({ experiences: [{ role: "QA Engineer Ssr", company: "Nubetech SA", achievements: [
      "Reduje el tiempo de regresión de 3 días a 6 horas automatizando 220 casos críticos con Playwright y TypeScript.",
    ] }] });
    const out = applyImport(buildDemoBase(), buildDemoProfiles(), d, merging(d, { kind: "new-profile", name: "Infra", onlyThis: true }));
    expect(cvText(out, out.newProfileId!)).toContain("Reduje el tiempo de regresión");
    // Y lo que el CV no traía sigue fuera.
    expect(cvText(out, out.newProfileId!)).not.toContain("Detecté un 35%");
  });
});
