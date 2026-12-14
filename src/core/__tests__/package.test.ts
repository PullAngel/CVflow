/** Everything needed to send one application, ready to copy. */
import * as pdfjs from "pdfjs-dist/legacy/build/pdf.mjs";
import { describe, expect, it } from "vitest";
import { CompanionDocsSchema, JobAnalysisSchema, ProfileSchema, VersionSchema } from "../domain/model";
import { companionDocsResponseSchema } from "../ai/responseSchemas";
import { buildCompanionPrompt } from "../prompt/PromptEngine";
import { buildResume } from "../tailor/buildResume";
import { buildDemoBase, buildDemoProfiles } from "../demo/demoData";
import { pdfDefinition } from "../export/pdf";
import { toPlainText } from "../export/text";
import { pdfToText } from "../import/pdfText";
import { relevantAnswers, defaultKit } from "../kit/answers";

const snapshot = buildResume(buildDemoBase(), buildDemoProfiles()[0]);
const profile = ProfileSchema.parse({ id: "p", name: "QA", createdAt: 0, updatedAt: 0 });

describe("documentos de postulación", () => {
  it("pide referido, mensaje a reclutador y por qué la empresa, sin mandar el contacto", () => {
    const prompt = buildCompanionPrompt(snapshot, JobAnalysisSchema.parse({}),
      { id: "j", rawText: "", company: "Acme", website: "", url: "", personalNotes: "", createdAt: 0 }, profile)
      .map((m) => m.content).join("\n");
    for (const piece of ["referralMessage", "recruiterMessage", "whyCompany", "[Contacto]"]) expect(prompt).toContain(piece);
    expect(companionDocsResponseSchema.required).toEqual(Object.keys(CompanionDocsSchema.shape));
  });

  it("los documentos de una sesión anterior siguen cargando", () => {
    expect(CompanionDocsSchema.parse({ linkedinMessage: "hola" })).toMatchObject({ referralMessage: "", whyCompany: "" });
  });

  it("una versión anterior cuenta como no enviada", () => {
    const old = { id: "v", profileId: "p", profileName: "QA", label: "x", createdAt: 0, snapshot };
    expect(VersionSchema.parse(old)).toMatchObject({ sentAt: null, contact: "" });
  });
});

describe("respuestas para este aviso", () => {
  const kit = defaultKit();
  kit.answers = kit.answers.map((a) => ({ ...a, short: a.id }));
  const list = relevantAnswers(kit, "Trabajo remoto. Indicar pretensión salarial.", "p");

  it("pone primero las que el aviso menciona, sin perder las demás", () => {
    expect(list.filter((a) => a.asked).map((a) => a.id)).toEqual(["salary-ars", "salary-usd", "mode"]);
    expect(list.slice(0, 3).every((a) => a.asked)).toBe(true);
    expect(list).toHaveLength(kit.answers.length);
  });

  it("omite las preguntas sin contestar", () => {
    expect(relevantAnswers(defaultKit(), "remoto", "p")).toEqual([]);
  });
});

describe("el PDF exportado se vuelve a leer", () => {
  it("conserva todo el contenido y el orden de las secciones", async () => {
    const pdfMake = (await import("pdfmake/build/pdfmake")).default as any;
    const fonts = (await import("pdfmake/build/vfs_fonts")).default as any;
    pdfMake.vfs = fonts.pdfMake?.vfs ?? fonts.vfs;
    const data: Uint8Array = await new Promise((resolve) => pdfMake.createPdf(pdfDefinition(snapshot)).getBuffer(resolve));
    const read = await pdfToText(new Uint8Array(data).slice().buffer as ArrayBuffer, pdfjs);

    // Line breaks and bullets differ by design; the words may not.
    const words = (t: string) => t.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
    const found = new Set(words(read));
    expect(words(toPlainText(snapshot)).filter((w) => !found.has(w))).toEqual([]);

    const positions = snapshot.sections.map((s) => read.indexOf(s.title));
    expect(positions.every((p) => p >= 0)).toBe(true);
    expect(positions).toEqual([...positions].sort((a, b) => a - b));
  }, 30_000);
});
