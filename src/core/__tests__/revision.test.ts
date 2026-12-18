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
