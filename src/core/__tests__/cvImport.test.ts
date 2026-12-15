import { inflateRawSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { Document, Header, Packer, Paragraph } from "docx";
import { docxToText } from "../import/docxText";
import {
  buildDraft, ExtractedCvSchema, extractContact, guessName, looksScrambled, mergeImport, redactCvText,
} from "../import/cvImport";
import { ProfessionalBaseSchema } from "../domain/model";
import { jobAnalysisResponseSchema, cvImportResponseSchema } from "../ai/responseSchemas";
import { buildCvImportPrompt } from "../prompt/PromptEngine";

const CV = `Ana Pérez
ana.perez@example.com | +54 9 11 5555-0000 | linkedin.com/in/anaperez
Analista QA
QA Analyst en Acme, 2019 - 2023
Automaticé 40 casos con Selenium.
Ingeniería en Sistemas, Universidad Nacional, 2018`;

const extracted = ExtractedCvSchema.parse({
  headline: "Analista QA",
  experiences: [
    { role: "QA Analyst", company: "Acme", startDate: "2019-03", endDate: "2023", achievements: ["Automaticé 40 casos con Selenium."] },
    { role: "DevOps Lead", company: "Globex", achievements: ["Desplegué Kubernetes."] },
  ],
  skills: [{ name: "Selenium", category: "tool" }],
});

describe("importación de CV", () => {
  const contact = extractContact(CV, guessName(CV));

  it("separa el contacto localmente", () => {
    expect(contact).toMatchObject({ fullName: "Ana Pérez", email: "ana.perez@example.com", phone: "+54 9 11 5555-0000" });
    expect(contact.links[0]).toMatchObject({ kind: "linkedin", url: "https://linkedin.com/in/anaperez" });
  });

  it("nada identificatorio llega al texto que se envía, y las fechas sí", () => {
    const sent = buildCvImportPrompt(redactCvText(CV, contact.fullName)).map((m) => m.content).join("\n");
    for (const secret of ["Ana", "Pérez", "ana.perez", "5555", "linkedin.com"]) {
      expect(sent).not.toMatch(new RegExp(`(?<!\\p{L})${secret.replace(".", "\\.")}(?!\\p{L})`, "u"));
    }
    expect(sent).toContain("2019 - 2023");
    expect(sent).toContain("Selenium");
  });

  it("marca lo que la IA devuelve y el CV no dice", () => {
    const [real, invented] = buildDraft(extracted, contact, CV).candidates;
    expect(real.unverified).toEqual([]);
    expect(invented.unverified).toContain("Kubernetes");
  });

  it("solo agrega lo marcado, sin pisar ni duplicar", () => {
    const draft = buildDraft(extracted, contact, CV);
    const ticked = new Set([draft.candidates[0].key]);
    const base = ProfessionalBaseSchema.parse({ personal: { fullName: "Ana P." } });
    const once = mergeImport(base, draft, ticked);
    const twice = mergeImport(once, buildDraft(extracted, contact, CV), ticked);
    expect(once.personal.fullName).toBe("Ana P.");
    expect(once.experiences.map((e) => e.company)).toEqual(["Acme"]);
    expect(once.experiences[0].startDate).toBe("2019-03");
    expect(twice.experiences).toHaveLength(1);
  });

  it("lee un .docx real, con el encabezado primero", async () => {
    const file = await Packer.toBuffer(new Document({
      sections: [{
        headers: { default: new Header({ children: [new Paragraph("Ana Pérez")] }) },
        children: [new Paragraph("Automaticé pruebas & reportes <v2>")],
      }],
    }));
    const buffer = new Uint8Array(file).slice().buffer;
    // Node 20 lacks DecompressionStream("deflate-raw"); browsers have it.
    const unzip = async (data: Uint8Array) => inflateRawSync(data).toString("utf8");
    expect(await docxToText(buffer, unzip)).toBe("Ana Pérez\n\nAutomaticé pruebas & reportes <v2>");
  });

  it("el esquema de respuesta declara las mismas secciones que el validador", () => {
    expect(Object.keys(cvImportResponseSchema.properties!).sort())
      .toEqual(Object.keys(ExtractedCvSchema.shape).sort());
    expect(jobAnalysisResponseSchema.type).toBe("OBJECT");
  });
});

describe("importación al modelo nuevo", () => {
  const RICH = `Ana Pérez
Redes: Wireshark, Nmap
Idiomas: Inglés B2 (Cambridge First)
Tecnicatura en Redes, ORT, 2022 - en curso
CTF Ekoparty 2025, equipo de cuatro.`;

  const rich = ExtractedCvSchema.parse({
    skills: [{ name: "Wireshark", group: "Redes" }, { name: "Nmap", group: "Pentesting" }],
    languages: [{ name: "Inglés", level: "advanced", cefr: "B2", certification: "Cambridge First" }],
    education: [{ institution: "ORT", degree: "Tecnicatura en Redes", startDate: "2022", status: "in-progress" }],
    activities: [{ name: "CTF Ekoparty", detail: "equipo de cuatro", year: "2025" }],
  });
  const contact = extractContact(RICH, "Ana Pérez");
  const all = (d: ReturnType<typeof buildDraft>) => new Set(d.candidates.map((c) => c.key));
  const load = (e: typeof rich, text = RICH, base = ProfessionalBaseSchema.parse({})) => {
    const draft = buildDraft(e, contact, text);
    return mergeImport(base, draft, all(draft));
  };

  it("llena grupo, MCER, certificado, estado y práctica", () => {
    const base = load(rich);
    expect(base.skills[0]).toMatchObject({ name: "Wireshark", group: "Redes" });
    expect(base.languages[0]).toMatchObject({ cefr: "B2", certification: "Cambridge First" });
    expect(base.education[0].status).toBe("in-progress");
    expect(base.activities[0]).toMatchObject({ name: "CTF Ekoparty", year: "2025", detail: "equipo de cuatro" });
  });

  it("descarta grupo, nivel, certificado y estado que el CV no dice", () => {
    const base = load(rich, "Ana Pérez\nWireshark, Nmap. Inglés. Tecnicatura, ORT, 2022. CTF Ekoparty");
    expect(base.skills.map((s) => s.group)).toEqual(["", ""]);
    expect(base.languages[0]).toMatchObject({ cefr: "", certification: "" });
    expect(base.education[0].status).toBe("");
  });

  it("un grupo inventado no entra aunque la habilidad sí", () => {
    expect(load(rich).skills[1]).toMatchObject({ name: "Nmap", group: "" });
  });

  it("completa lo vacío de una entrada que ya estaba, sin pisar lo escrito", () => {
    const existing = ProfessionalBaseSchema.parse({
      skills: [{ id: "s", name: "Wireshark", category: "tool" }],
      languages: [{ id: "l", name: "Inglés", level: "fluent", cefr: "C1" }],
    });
    const base = load(rich, RICH, existing);
    expect(base.skills.find((s) => s.id === "s")).toMatchObject({ group: "Redes", category: "tool" });
    expect(base.languages).toHaveLength(1);
    expect(base.languages[0]).toMatchObject({ cefr: "C1", level: "fluent", certification: "Cambridge First" });
  });

  it("la revisión muestra los datos nuevos antes de guardar", () => {
    const details = buildDraft(rich, contact, RICH).candidates.map((c) => c.detail).join(" | ");
    for (const piece of ["Redes", "B2", "Cambridge First", "en curso", "2025"]) expect(details).toContain(piece);
  });

  it("el esquema pide cada campo que el validador lee, y sin enumerados vacíos", () => {
    for (const [section, shape] of Object.entries(ExtractedCvSchema.parse({}))) {
      if (Array.isArray(shape)) expect(cvImportResponseSchema.properties![section].type).toBe("ARRAY");
    }
    const props = (section: string) => Object.keys(cvImportResponseSchema.properties![section].items!.properties!);
    expect(props("skills")).toContain("group");
    expect(props("languages")).toEqual(expect.arrayContaining(["cefr", "certification"]));
    expect(props("education")).toContain("status");
    expect(props("activities")).toEqual(["name", "detail", "year"]);
    expect(JSON.stringify(cvImportResponseSchema)).not.toContain('""');
  });
});

describe("texto mezclado por columnas", () => {
  it("avisa cuando las líneas traen dos textos separados por un hueco", () => {
    const mixed = Array(10).fill("Automaticé pruebas para clientes        Manejo avanzado de redes Linux").join("\n");
    expect(looksScrambled(mixed)).toBe(true);
  });

  it("avisa cuando casi todo son palabras sueltas", () => {
    expect(looksScrambled("Ana\nPérez\nAnalista\nQA\nInglés\nSQL\nGit\nLinux\nRedes\nNmap\nJira\n2019")).toBe(true);
  });

  it("no avisa con un CV normal, ni con fechas alineadas a la derecha", () => {
    expect(looksScrambled(CV)).toBe(false);
    expect(looksScrambled(Array(10).fill("QA Analyst en la empresa Acme\t\tEne 2019 - Dic 2023").join("\n"))).toBe(false);
  });
});

describe("prompt de importación", () => {
  it("fija las claves JSON, para que Claude no invente las suyas en español", () => {
    const system = buildCvImportPrompt("texto").map((m) => m.content).join("\n");
    for (const key of ['"experiences"', '"education"', '"achievements"', '"startDate"', '"cefr"', '"activities"']) expect(system).toContain(key);
    expect(system).toContain("EXACTAMENTE estas claves");
  });
});

import { buildDemoBase, hasDemoData, stripDemoData } from "../demo/demoData";

describe("datos de ejemplo de la demo", () => {
  it("se reconocen y se quitan sin tocar lo propio", () => {
    const own = ProfessionalBaseSchema.parse({ personal: { fullName: "Ana Pérez" }, experiences: [{ id: "e1", role: "Soporte", company: "Mi empresa", location: "", startDate: "2020-01", endDate: null, summary: "", achievements: [], technologies: [], tags: [] }] });
    expect(hasDemoData(own)).toBe(false);
    const mixed = structuredClone(buildDemoBase());
    mixed.experiences.push(own.experiences[0]);
    expect(hasDemoData(mixed)).toBe(true);
    const clean = stripDemoData(mixed);
    expect(clean.experiences.map((e) => e.company)).toEqual(["Mi empresa"]);
    expect(clean.personal.email).toBe("");
    expect(clean.personal.links).toEqual([]);
    expect(hasDemoData(clean)).toBe(false);
  });
});

describe("tus datos personales al importar", () => {
  const text = "Ana Pérez\nana@mail.com\n+54 9 11 4444 5555\nQA\n";
  const draft = () => buildDraft(ExtractedCvSchema.parse({ headline: "QA", summary: "", location: "" }), extractContact(text, "Ana Pérez"), text);
  it("reemplaza los datos de ejemplo cuando lo pides", () => {
    const merged = mergeImport(buildDemoBase(), draft(), new Set(), { replacePersonal: true });
    expect(merged.personal.email).toBe("ana@mail.com");
    expect(merged.personal.fullName).toBe("Ana Pérez");
  });
  it("sin pedirlo, no pisa lo que ya había", () => {
    const merged = mergeImport(buildDemoBase(), draft(), new Set());
    expect(merged.personal.email).toBe("alex.rivera.qa@example.com");
  });
});
