/** What Claude answers for a CV is not always in the shape the prompt asked for. */
import { describe, expect, it } from "vitest";
import { normalizeExtracted } from "../import/cvNormalize";
import { ExtractedCvSchema } from "../import/cvImport";

const parse = (raw: unknown) => ExtractedCvSchema.parse(normalizeExtracted(raw));

describe("respuesta con claves en español", () => {
  const spanish = {
    cv: {
      titular: "QA Engineer",
      experiencia: [{ puesto: "Analista QA", empresa: "Acme", periodo: "Oct. 2023 - Actualidad", logros: ["Automaticé pruebas", "Reduje defectos"] }],
      formacion: [
        { titulo: "Tecnicatura en Ciberseguridad", institucion: "IFTS 18", fechas: "2021 - 2024", estado: "en curso" },
        { titulo: "Curso de Python", institucion: "Platzi", fecha: "2022" },
        { titulo: "Certificación ISTQB Foundation", institucion: "ISTQB", fecha: "2023" },
        { titulo: "Ekoparty 2023", detalle: "Asistente a conferencias" },
      ],
      idiomas: [{ idioma: "Inglés", nivel: "Avanzado (B2)" }],
      habilidades: { Redes: ["Wireshark", "Nmap"], Herramientas: "Postman · Cypress" },
    },
  };

  it("encuentra puestos y estudios en vez de descartarlos", () => {
    const cv = parse(spanish);
    expect(cv.experiences).toHaveLength(1);
    expect(cv.experiences[0]).toMatchObject({ role: "Analista QA", company: "Acme", startDate: "2023-10", endDate: "" });
    expect(cv.experiences[0].achievements).toEqual(["Automaticé pruebas", "Reduje defectos"]);
    expect(cv.education).toHaveLength(1);
    expect(cv.education[0]).toMatchObject({ degree: "Tecnicatura en Ciberseguridad", status: "in-progress", startDate: "2021", endDate: "2024" });
  });
  it("reparte cursos, certificaciones y actividades en su sección", () => {
    const cv = parse(spanish);
    expect(cv.courses.map((c) => c.name)).toEqual(["Curso de Python"]);
    expect(cv.certifications.map((c) => c.name)).toEqual(["Certificación ISTQB Foundation"]);
    expect(cv.activities.map((a) => a.name)).toEqual(["Ekoparty 2023"]);
  });
  it("idiomas con MCER y habilidades con su grupo", () => {
    const cv = parse(spanish);
    expect(cv.languages[0]).toMatchObject({ name: "Inglés", level: "advanced", cefr: "B2" });
    expect(cv.skills.map((s) => `${s.group}:${s.name}`)).toEqual(["Redes:Wireshark", "Redes:Nmap", "Herramientas:Postman", "Herramientas:Cypress"]);
  });
});

describe("respuesta ya en el formato pedido", () => {
  it("no la toca ni reparte sus secciones por adivinanza", () => {
    const cv = parse({
      headline: "Dev", summary: "", location: "", experiences: [], projects: [],
      education: [{ institution: "UBA", degree: "Curso de ingreso", field: "", startDate: "2020", endDate: "2021", status: "completed" }],
      courses: [], certifications: [], languages: [], skills: [], activities: [],
    });
    expect(cv.education).toHaveLength(1);
    expect(cv.education[0].status).toBe("completed");
  });
  it("una lista suelta de trabajos también sirve", () => {
    const cv = parse([{ cargo: "Dev", empresa: "X", desde: "03/2020", hasta: "2022" }]);
    expect(cv.experiences[0]).toMatchObject({ role: "Dev", company: "X", startDate: "2020-03", endDate: "2022" });
  });
});
