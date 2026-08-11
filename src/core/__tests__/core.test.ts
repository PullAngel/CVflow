import { describe, expect, it } from "vitest";
import {
  buildAnalysisPrompt, buildCompanionPrompt, buildProposalPrompt, redactBase,
} from "../prompt/PromptEngine";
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

describe("privacidad de los prompts realmente enviados", () => {
  // redactBase() sola no prueba nada: lo que viaja es el texto final de cada
  // prompt. Estos tests miran exactamente eso, mensaje por mensaje.
  const snapshot = buildResume(base, profile);
  const analysis = {
    detectedLanguage: "es" as const, roleTitle: "QA Engineer", seniority: "Ssr",
    hardSkills: [], tools: [], methodologies: [], softSkills: [],
    atsKeywords: ["SQL"], responsibilities: [], niceToHave: [],
    matched: [], missing: [], questions: [],
  };
  const job = {
    id: "job-1", rawText: "Buscamos QA Engineer con SQL y Playwright.",
    company: "Acme", website: "", url: "",
    personalNotes: "Nota privada: me lo recomendó un amigo.",
    createdAt: 0,
  };

  const sensibles: [string, string][] = [
    ["nombre completo", base.personal.fullName],
    ["teléfono", base.personal.phone],
    ["email", base.personal.email],
  ];

  for (const [etiqueta, valor] of sensibles) {
    it(`el prompt de análisis no envía el ${etiqueta}`, () => {
      const texto = buildAnalysisPrompt(job, base, profile).map((m) => m.content).join("\n");
      expect(texto).not.toContain(valor);
    });

    it(`el prompt de propuestas no envía el ${etiqueta}`, () => {
      const texto = buildProposalPrompt(snapshot, analysis, profile, "").map((m) => m.content).join("\n");
      expect(texto).not.toContain(valor);
    });

    it(`el prompt de documentos de postulación no envía el ${etiqueta}`, () => {
      const texto = buildCompanionPrompt(snapshot, analysis, job, profile).map((m) => m.content).join("\n");
      expect(texto).not.toContain(valor);
    });
  }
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
