import { describe, expect, it } from "vitest";
import { redactBase } from "../prompt/PromptEngine";
import { toMarkdown, toPlainText } from "../export/text";
import { diffLines } from "../tailor/diff";
import { buildResume } from "../tailor/buildResume";
import { buildDemoBase, buildDemoProfiles } from "../demo/demoData";
import { BackupSchema, SCHEMA_VERSION } from "../domain/model";

const base = buildDemoBase();
const [profile] = buildDemoProfiles();

describe("redactBase (contexto mínimo hacia la IA)", () => {
  it("nunca expone datos sensibles: teléfono, email, salario ni notas privadas", () => {
    const serialized = JSON.stringify(redactBase(base));
    expect(serialized).not.toContain(base.personal.phone);
    expect(serialized).not.toContain(base.personal.email);
    expect(serialized).not.toContain(base.personal.fullName);
    expect(serialized).not.toContain("Nota privada");
    expect(serialized).not.toContain("salary");
  });

  it("sí expone lo necesario para adaptar el CV", () => {
    const r = redactBase(base);
    expect(r.experiences.length).toBeGreaterThan(0);
    expect(r.skills.map((s) => s.name)).toContain("SQL");
  });
});

describe("exportadores de texto", () => {
  const snapshot = buildResume(base, profile);

  it("markdown contiene nombre, secciones y viñetas de logros", () => {
    const md = toMarkdown(snapshot);
    expect(md).toContain("# Alex Rivera");
    expect(md).toContain("## Experiencia laboral");
    expect(md).toMatch(/^- /m);
  });

  it("texto plano es legible por ATS: sin markdown, con secciones en mayúsculas", () => {
    const txt = toPlainText(snapshot);
    expect(txt).toContain("EXPERIENCIA LABORAL");
    expect(txt).not.toContain("##");
  });
});

describe("diffLines", () => {
  it("detecta líneas agregadas, eliminadas e iguales", () => {
    const d = diffLines("a\nb\nc", "a\nx\nc");
    expect(d).toEqual([
      { type: "same", text: "a" },
      { type: "removed", text: "b" },
      { type: "added", text: "x" },
      { type: "same", text: "c" },
    ]);
  });
});

describe("BackupSchema", () => {
  it("valida un respaldo completo bien formado y rechaza uno corrupto", () => {
    const good = {
      app: "cvflow", schemaVersion: SCHEMA_VERSION, exportedAt: Date.now(),
      base, profiles: buildDemoProfiles(), versions: [], settings: {},
    };
    expect(BackupSchema.safeParse(good).success).toBe(true);
    expect(BackupSchema.safeParse({ app: "otra-app" }).success).toBe(false);
  });
});
