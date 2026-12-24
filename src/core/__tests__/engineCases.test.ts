/**
 * The cases listed in Angel's document (24/12/2026), one test each, by their
 * number there. 14 and 15 belong to stage 4 and 17 to a later one.
 */
import { describe, expect, it } from "vitest";
import { ProfessionalBaseSchema, ProfileSchema, ApplicationKitSchema, type ApplicationKit } from "../domain/model";
import { buildDraft, ExtractedCvSchema } from "../import/cvImport";
import { defaultKit, suggestedAnswers } from "../kit/answers";
import { languageOf, matchPosting } from "../match/posting";
import { searchAngles } from "../search/reverseSearch";
import { buildResume } from "../tailor/buildResume";
import { triage } from "../triage/triage";

const today = new Date(2026, 11, 24);
const mixed = ProfessionalBaseSchema.parse({
  experiences: [
    { id: "a", role: "Tester QA", company: "A", startDate: "2023-10" },
    { id: "b", role: "Supervisora de retail", company: "B", startDate: "2017-01", endDate: "2023-09" },
  ],
  languages: [{ id: "l", name: "Inglés", level: "intermediate", cefr: "B1" }],
  skills: [{ id: "s", name: "SQL", category: "technical" }, { id: "w", name: "Wazuh", category: "tool" }],
});
const profile = (name: string, rules = {}) => ProfileSchema.parse({ id: "p", name, rules, createdAt: 0, updatedAt: 0 });
const read = (rawText: string, kit?: ApplicationKit, base = mixed) => matchPosting({ job: { rawText }, base, profile: profile("QA"), kit, today });
const draft = (cv: object, text: string) => buildDraft(ExtractedCvSchema.parse(cv), { fullName: "", email: "", phone: "", links: [] } as never, text);
const preferences = ApplicationKitSchema.parse({}).preferences;

describe("años", () => {
  it("1. cuenta los años del rubro y deja el total aparte", () => {
    expect(suggestedAnswers(mixed, today).years).toBe("Tester QA: 3 años · Supervisora de retail: 6 años · total: 9 años");
  });
  it("2. un perfil SOC junior busca como junior", () => {
    expect(searchAngles(mixed, [profile("SOC junior")], today)[0].seniority).toBe("junior");
  });
  it.each([
    ["8", "QA Junior\nRequisitos:\n- Experiencia mínima de 1 año", 1, "cumple"],
    ["9", "QA\nRequisitos:\n- 1 a 2 años de experiencia", 1, "cumple"],
    ["10", "Responsable\nRequisitos:\n- 15 años en seguridad", 15, "no cumple"],
  ])("%s. lee el mínimo que pide", (_n, text, min, verdict) => {
    const row = read(text).find((r) => r.req.area === "años");
    expect(row).toMatchObject({ verdict, req: { min } });
  });
});

describe("importar sin suponer", () => {
  it("3. un idioma sin nivel queda sin nivel, y el CV no inventa uno", () => {
    const d = draft({ languages: [{ name: "Inglés" }] }, "Idiomas: Inglés");
    expect(d.candidates[0].value).toMatchObject({ level: "", cefr: "" });
    expect(d.candidates[0].detail).toContain("falta confirmar");
    const base = ProfessionalBaseSchema.parse({ languages: [d.candidates[0].value] });
    expect(buildResume(base, profile("QA")).sections[0].inline).toEqual(["Inglés"]);
  });
  it("4. un trabajo sin fecha de fin no es actual ni suma años", () => {
    const cv = { experiences: [{ role: "Cajera", company: "Tienda", startDate: "2015-03" }] };
    const d = draft(cv, "Cajera, Tienda, marzo 2015");
    expect(d.candidates[0].value).toMatchObject({ endDate: null, endUnknown: true });
    const base = ProfessionalBaseSchema.parse({ experiences: [d.candidates[0].value] });
    expect(buildResume(base, profile("QA")).sections[0].items[0].subtitle).toBe("Mar 2015");
    expect(suggestedAnswers(base, today).years).toBeUndefined();
  });
  it("4b. si el CV dice «Actualidad», sí es actual", () => {
    const cv = { experiences: [{ role: "Cajera", company: "Tienda", startDate: "2015-03" }] };
    expect(draft(cv, "Cajera, Tienda\nMarzo 2015 – Actualidad").candidates[0].value).not.toHaveProperty("endUnknown");
  });
});

describe("leer el aviso", () => {
  it("5. inglés B1 no cumple un C1 excluyente", () => {
    const t = triage({ text: "QA\nRequisitos:\n- Inglés avanzado C1 excluyente", company: "", base: mixed, profile: profile("QA"), preferences, today });
    expect(t.gates).toMatchObject([{ verdict: "no cumple", req: { kind: "excluyente", area: "idioma" } }]);
  });
  it("6. permiso y turnos son preguntas, y el banco de respuestas las contesta", () => {
    const text = "Analista\nRequisitos:\n- Permiso de trabajo en Argentina\n- Turnos rotativos 24x7";
    expect(read(text).map((r) => [r.req.area, r.verdict])).toEqual([["permiso", "preguntar"], ["turno", "preguntar"]]);
    const kit = defaultKit();
    kit.answers.find((a) => a.id === "permit")!.short = "Sí";
    kit.answers.find((a) => a.id === "shifts")!.short = "No, solo de día";
    expect(read(text, kit).map((r) => r.verdict)).toEqual(["cumple", "no cumple"]);
  });
  it("7. cuenta aparte lo obligatorio y lo deseable", () => {
    const t = triage({ text: "Analista\nRequisitos:\n- SQL\n- SIEM\nDeseable:\n- Cypress\n- Docker\n- Terraform", company: "", base: mixed, profile: profile("QA"), preferences, today });
    expect(t.count.must).toMatchObject({ ok: 2, total: 2 });
    expect(t.count.nice).toMatchObject({ ok: 0, total: 3 });
  });
  it("11. reconoce los nombres aunque el aviso esté escrito en frases", () => {
    const text = "Analista de seguridad\nVas a monitorear alertas en Sentinel y QRadar, investigar en el EDR, revisar accesos con el equipo de IAM y mapear lo que encuentres a MITRE.";
    const terms = read(text).map((r) => r.req.term).join(" | ");
    for (const name of ["Sentinel", "QRadar", "EDR", "IAM", "MITRE"]) expect(terms).toContain(name);
  });
  it("12. no corta nombres con barras ni con ejemplos entre paréntesis", () => {
    const rows = read("Analista\nRequisitos:\n- EDR (CrowdStrike, SentinelOne)\n- TCP/IP");
    expect(rows.map((r) => r.req.term)).toEqual(["EDR", "TCP/IP"]);
    expect(rows[0].req.variants).toEqual(["CrowdStrike", "SentinelOne"]);
  });
  it("13. el nombre del puesto no es un requisito", () => {
    expect(read("Analista SOC Jr\nRequisitos:\n- SQL").map((r) => r.req.term)).toEqual(["SQL"]);
  });
  it("16. distingue el idioma del aviso", () => {
    expect(languageOf("We are looking for a tester to join our team. You will work with the product team and have experience in testing.")).toBe("en");
    expect(languageOf("Buscamos una persona para el equipo de pruebas con experiencia en la empresa y ganas de aprender de los demás.")).toBe("es");
    expect(languageOf("QA")).toBeNull();
  });
});

describe("Wazuh y SIEM", () => {
  it("un producto demuestra su familia, y la familia no demuestra otros productos", () => {
    const rows = read("Analista\nRequisitos:\n- SIEM\n- QRadar");
    expect(rows.map((r) => [r.req.term, r.verdict])).toEqual([["SIEM", "cumple"], ["QRadar", "no cumple"]]);
  });
});
