import { describe, expect, it } from "vitest";
import { buildResume } from "../tailor/buildResume";
import { buildDemoBase, buildDemoProfiles } from "../demo/demoData";

describe("buildResume (resolver determinista)", () => {
  const base = buildDemoBase();
  const [profileEs, profileEn] = buildDemoProfiles();

  it("resuelve todas las secciones visibles en el orden del perfil", () => {
    const s = buildResume(base, profileEs);
    const ids = s.sections.map((x) => x.sectionId);
    expect(ids[0]).toBe("summary");
    expect(ids).toContain("experience");
    expect(ids).not.toContain("interests"); // oculta por defecto
  });

  it("respeta la prioridad de habilidades del perfil", () => {
    const s = buildResume(base, profileEs); // prioridad: SQL primero
    const skills = s.sections.find((x) => x.sectionId === "skills")!;
    expect(skills.inline[0]).toBe("SQL");
  });

  it("traduce títulos y periodo según el idioma del perfil", () => {
    const en = buildResume(base, profileEn);
    expect(en.sections.find((x) => x.sectionId === "experience")!.title).toBe("Work experience");
    const current = en.sections
      .find((x) => x.sectionId === "experience")!
      .items.find((i) => i.subtitle.includes("Present"));
    expect(current).toBeDefined();
  });

  it("excluye ítems marcados por overrides del perfil sin tocar la base", () => {
    const target = base.experiences[2]; // experiencia de retail
    const profile = {
      ...profileEs,
      overrides: [{ itemId: target.id, include: false, textOverride: "" }],
    };
    const s = buildResume(base, profile);
    const exp = s.sections.find((x) => x.sectionId === "experience")!;
    expect(exp.items.map((i) => i.id)).not.toContain(target.id);
    expect(base.experiences).toHaveLength(3); // la base queda intacta
  });

  it("un cambio en la base se refleja en todos los perfiles (única fuente de verdad)", () => {
    const edited = structuredClone(base);
    edited.experiences[0].role = "Senior QA Engineer";
    for (const p of [profileEs, profileEn]) {
      const s = buildResume(edited, p);
      const exp = s.sections.find((x) => x.sectionId === "experience")!;
      expect(exp.items[0].title).toContain("Senior QA Engineer");
    }
  });
});
