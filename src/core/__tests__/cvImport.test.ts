import { inflateRawSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { Document, Header, Packer, Paragraph } from "docx";
import { docxToText } from "../import/docxText";
import {
  buildDraft, ExtractedCvSchema, extractContact, guessName, mergeImport, redactCvText,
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
