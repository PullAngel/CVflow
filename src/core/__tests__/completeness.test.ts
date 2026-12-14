import { describe, expect, it } from "vitest";
import { ProfessionalBaseSchema } from "../domain/model";
import { completeness } from "../completeness";

const start = {
  personal: { fullName: "Ana", email: "a@b.test" },
  experiences: [{ id: "e", role: "QA", company: "Acme", startDate: "2020", achievements: [] }],
  skills: [{ id: "1", name: "SQL", category: "technical" }],
};

describe("medidor de completitud", () => {
  it("una base vacía está en cero y no alcanza para un CV", () => {
    const c = completeness(ProfessionalBaseSchema.parse({}));
    expect(c).toMatchObject({ percent: 0, ready: false });
  });

  it("con contacto, una experiencia y habilidades ya sale un CV, aunque falten cosas", () => {
    const c = completeness(ProfessionalBaseSchema.parse(start));
    expect(c.ready).toBe(true);
    expect(c.percent).toBeGreaterThan(0);
    expect(c.percent).toBeLessThan(100);
    expect(c.missing.join(" | ")).toMatch(/Logros/);
  });

  it("completar lo que falta lo quita de la lista y llega a 100", () => {
    const full = ProfessionalBaseSchema.parse({
      ...start,
      personal: { fullName: "Ana", email: "a@b.test", phone: "1", location: "BA", headline: "QA", summary: "Resumen",
        links: [{ id: "l", label: "GitHub", url: "github.com/a" }] },
      experiences: [{ id: "e", role: "QA", company: "Acme", startDate: "2020", achievements: [{ id: "a", text: "Automaticé" }] }],
      skills: ["SQL", "Git", "Nmap"].map((name) => ({ id: name, name, category: "technical", group: "Redes" })),
      education: [{ id: "d", institution: "ORT", degree: "Tester" }],
      languages: [{ id: "i", name: "Inglés", level: "advanced" }],
    });
    expect(completeness(full)).toEqual({ percent: 100, ready: true, missing: [] });
  });
});
