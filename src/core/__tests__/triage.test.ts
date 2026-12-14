/** Deciding on a posting in under a minute, on the device, without AI. */
import { describe, expect, it } from "vitest";
import { ApplicationKitSchema, ProfessionalBaseSchema, ProfileSchema } from "../domain/model";
import { sharedJob, triage } from "../triage/triage";

const base = ProfessionalBaseSchema.parse({
  experiences: [{
    id: "e", role: "QA", company: "Acme", startDate: "2023-01", endDate: "2026-01",
    achievements: [{ id: "a", text: "Automaticé pruebas con Playwright" }],
  }],
  skills: [
    { id: "1", name: "Java", category: "technical" },
    { id: "2", name: "APIs REST", category: "technical", aliases: ["servicios web"] },
    { id: "3", name: "Postman", category: "tool" },
  ],
});
const profile = (rules: Record<string, unknown> = {}) =>
  ProfileSchema.parse({ id: "p", name: "QA", rules, createdAt: 0, updatedAt: 0 });
const prefs = (patch: Record<string, unknown> = {}) =>
  ApplicationKitSchema.parse({ preferences: patch }).preferences;
const run = (text: string, patch: Record<string, unknown> = {}, company = "") =>
  triage({ text, company, base, profile: profile(), preferences: prefs(patch), today: new Date(2026, 0, 1) });

describe("encaje sin IA", () => {
  it("separa lo que tienes de lo que no, usando sinónimos y sin confundir Java con JavaScript", () => {
    const { fit } = run("Buscamos QA: servicios web, Playwright, JavaScript y Docker.");
    expect(fit.have.sort()).toEqual(["APIs REST", "Playwright"]);
    expect(fit.missing.sort()).toEqual(["docker", "javascript"]);
    expect(fit.score).toBe(50);
  });

  it("dice qué tienes en la Base pero no sale en el CV de este perfil", () => {
    const { fit } = triage({
      text: "Pedimos Postman y Java.", company: "", base, preferences: prefs(),
      profile: profile({ hiddenSections: ["skills"] }),
    });
    expect(fit.hidden.sort()).toEqual(["Java", "Postman"]);
  });

  it("sin nada reconocible no inventa un porcentaje", () => {
    expect(run("Buscamos una persona proactiva.").fit.score).toBeNull();
  });
});

describe("tus límites", () => {
  const POSTING = "QA Senior\nModalidad presencial. Sueldo $ 900.000. Pedimos 5 años de experiencia en COBOL.";

  it("avisa lo que el aviso no cumple", () => {
    const { limits } = run(POSTING, {
      modes: ["remote"], seniority: ["junior", "semi"], minSalary: { amount: "1.200.000", currency: "ARS" },
      excludedTech: ["COBOL"], excludedCompanies: ["Globex"],
    }, "Globex SA");
    const all = limits.join(" | ");
    for (const piece of ["presencial", "senior", "900.000", "COBOL", "Globex", "5 años"]) expect(all).toContain(piece);
  });

  it("sin límites cargados solo compara los años", () => {
    expect(run(POSTING).limits).toHaveLength(1);
    expect(run("QA remoto. 2 años de experiencia.").limits).toEqual([]);
  });

  it("no compara monedas distintas ni se queja de un híbrido aceptado", () => {
    const { limits } = run("Híbrido, 2 días presencial. USD 2.000", {
      modes: ["hybrid"], minSalary: { amount: "1200000", currency: "ARS" },
    });
    expect(limits).toEqual([]);
  });
});

describe("señales de aviso fantasma", () => {
  it("marca las que se ven en el texto", () => {
    const { signals } = run("Importante empresa. Envía tu DNI y CBU por WhatsApp al 11 5555.");
    expect(signals).toHaveLength(4);
  });

  it("un aviso completo no marca ninguna", () => {
    expect(run("En Acme buscamos QA. Sueldo USD 2000. Postula en el portal.", {}, "Acme").signals).toEqual([]);
  });
});

describe("aviso compartido desde el celular", () => {
  it("toma el texto y el enlace, venga donde venga", () => {
    expect(sharedJob("?title=QA&text=Buscamos+QA+https%3A%2F%2Fx.test%2Fa")).toEqual({
      rawText: "QA\nBuscamos QA https://x.test/a", url: "https://x.test/a",
    });
    expect(sharedJob("?url=https%3A%2F%2Fx.test%2Fb")).toEqual({ rawText: "https://x.test/b", url: "https://x.test/b" });
    expect(sharedJob("")).toBeNull();
  });
});
