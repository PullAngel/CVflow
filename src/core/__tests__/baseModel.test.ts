/**
 * The base has to hold what real résumés contain: named skill groups, CEFR
 * levels, unfinished studies, practice/community entries and skill synonyms.
 */
import { describe, expect, it } from "vitest";
import { BackupSchema, ProfessionalBaseSchema, ProfileSchema } from "../domain/model";
import { buildResume } from "../tailor/buildResume";
import { validateProposals } from "../tailor/proposals";
import { supportedKeywords } from "../tailor/evidence";
import { toMarkdown, toPlainText } from "../export/text";
import { contactText, inlineLines } from "../export/format";
import { estimateLength } from "../export/estimate";
import { buildAnalysisPrompt, buildProposalPrompt } from "../prompt/PromptEngine";

const skill = (name: string, group = "", aliases: string[] = []) =>
  ({ id: name, name, category: "technical" as const, group, aliases });

const base = (patch: Record<string, unknown> = {}) =>
  ProfessionalBaseSchema.parse({
    skills: [skill("Wireshark", "Redes"), skill("Postman", "Testing"), skill("Nmap", "Redes"), skill("Git")],
    ...patch,
  });

const profile = (rules: Record<string, unknown> = {}) =>
  ProfileSchema.parse({ id: "p", name: "QA", rules, createdAt: 0, updatedAt: 0 });

const section = (s: ReturnType<typeof buildResume>, id: string) => s.sections.find((x) => x.sectionId === id);

describe("grupos de habilidades", () => {
  it("exporta un renglón por grupo, en el orden de la base, y lo suelto al final", () => {
    const text = toPlainText(buildResume(base(), profile()));
    expect(text).toContain("Redes: Wireshark, Nmap\nTesting: Postman\nGit");
    expect(toMarkdown(buildResume(base(), profile()))).toContain("Redes: Wireshark · Nmap");
  });

  it("la habilidad priorizada arrastra a su grupo al principio", () => {
    const s = buildResume(base(), profile({ skillPriority: ["Postman"] }));
    expect(inlineLines(section(s, "skills")!, ", ")[0]).toBe("Testing: Postman");
  });

  it("sin grupos queda un solo renglón, en el orden en que la persona las cargó", () => {
    const s = buildResume(base({ skills: [skill("SQL"), skill("Git")] }), profile());
    expect(inlineLines(section(s, "skills")!, ", ")).toEqual(["SQL, Git"]);
  });

  it("el estimador cuenta un renglón por grupo", () => {
    const flat = base({ skills: [skill("A"), skill("B"), skill("C")] });
    const grouped = base({ skills: [skill("A", "x"), skill("B", "y"), skill("C", "z")] });
    expect(estimateLength(buildResume(grouped, profile()), 1).lines)
      .toBeGreaterThan(estimateLength(buildResume(flat, profile()), 1).lines);
  });
});

describe("idiomas, estudios y enlaces", () => {
  it("usa el nivel MCER y la certificación cuando están", () => {
    const b = base({ languages: [
      { id: "1", name: "Inglés", level: "advanced", cefr: "C1", certification: "Cambridge CAE" },
      { id: "2", name: "Francés", level: "basic" },
    ] });
    expect(section(buildResume(b, profile()), "languages")!.inline)
      .toEqual(["Inglés (C1, Cambridge CAE)", "Francés (básico)"]);
  });

  it("un estudio sin terminar o en curso no se presenta como actual o recibido", () => {
    const b = base({ education: [
      { id: "a", institution: "UBA", degree: "Sistemas", startDate: "2018", status: "incomplete" },
      { id: "b", institution: "UTN", degree: "Redes", startDate: "2024", status: "in-progress" },
      { id: "c", institution: "ORT", degree: "Tester", startDate: "2022", status: "completed" },
    ] });
    expect(section(buildResume(b, profile()), "education")!.items.map((i) => i.subtitle))
      .toEqual(["UBA · 2018 · Sin terminar", "UTN · 2024 · En curso", "ORT · 2022"]);
  });

  it("cada enlace lleva su etiqueta delante", () => {
    const b = base({ personal: { email: "a@b.test", links: [{ id: "l", label: "GitHub", url: "github.com/x" }] } });
    expect(contactText(buildResume(b, profile()))).toBe("a@b.test  ·  GitHub: github.com/x");
  });
});

describe("práctica y comunidad", () => {
  const b = base({ activities: [{ id: "ctf", name: "CTF Ekoparty", detail: "Equipo de 4", year: "2025" }] });

  it("aparece también en un perfil guardado antes de que existiera la sección", () => {
    const old = profile({ sectionOrder: ["summary", "skills"] });
    const s = section(buildResume(b, old), "activities")!;
    expect(s.title).toBe("Práctica y comunidad");
    expect(s.items[0]).toMatchObject({ title: "CTF Ekoparty", subtitle: "2025", body: "Equipo de 4" });
  });

  it("llega a la IA", () => {
    const prompt = JSON.stringify(buildAnalysisPrompt({ id: "j", rawText: "QA", company: "", website: "", url: "", personalNotes: "", createdAt: 0 }, b, profile()));
    expect(prompt).toContain("CTF Ekoparty");
  });
});

describe("sinónimos", () => {
  const b = base({ skills: [skill("Agile", "", ["Scrum"])] });

  it("no respaldan texto que proponga la IA ni keywords del archivo", () => {
    const result = validateProposals(
      [{ kind: "rewrite-summary", section: "summary", description: "d", after: "Trabajo con Scrum" }],
      b, profile(),
    );
    expect(result.proposals).toHaveLength(0);
    expect(supportedKeywords(["Scrum"], b)).toEqual([]);
  });

  it("no viajan a la IA", () => {
    const job = { id: "j", rawText: "QA", company: "", website: "", url: "", personalNotes: "", createdAt: 0 };
    const analysis = JSON.stringify(buildAnalysisPrompt(job, b, profile()));
    const proposal = JSON.stringify(buildProposalPrompt(buildResume(b, profile()), {} as never, profile(), ""));
    expect(analysis + proposal).not.toContain('aliases');
    expect(analysis).not.toContain('\\"Scrum\\"');
  });
});

describe("datos guardados antes del cambio", () => {
  it("un respaldo anterior sigue cargando, con los campos nuevos vacíos", () => {
    const parsed = BackupSchema.parse({
      app: "cvflow", schemaVersion: 1, exportedAt: 0, profiles: [], versions: [],
      base: {
        skills: [{ id: "s", name: "SQL", category: "technical" }],
        languages: [{ id: "l", name: "Inglés", level: "advanced" }],
        education: [{ id: "e", institution: "X", degree: "Y" }],
      },
    });
    expect(parsed.base.skills[0]).toMatchObject({ group: "", aliases: [] });
    expect(parsed.base.languages[0].cefr).toBe("");
    expect(parsed.base.education[0].status).toBe("");
    expect(parsed.base.activities).toEqual([]);
  });
});
