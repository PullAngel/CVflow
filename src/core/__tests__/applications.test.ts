/** The application log: what was sent, to whom, and with which résumé. */
import { describe, expect, it } from "vitest";
import type { Application, ResumeSnapshot } from "../domain/model";
import {
  findApplication, reviewRows, todoItems, trackApplication, withCvCopy,
} from "../applications/applications";

const NOW = new Date(2026, 11, 15, 10).getTime();
const snap = (headline: string): ResumeSnapshot => ({
  language: "es", fullName: "Ana", headline, contactLine: "", links: [], sections: [], atsKeywords: [],
});
const app = (p: Partial<Application> = {}): Application => ({
  id: "a1", company: "Acme", role: "QA", url: "", status: "preparando", sentDate: "", notes: "", contact: "",
  profileName: "", nextStep: "", nextDate: "", createdAt: NOW, updatedAt: NOW, versionId: "", cvCopy: null, cvCopyAt: 0, ...p,
});

describe("buscar una postulación ya anotada", () => {
  it("reconoce el mismo aviso de LinkedIn aunque el link venga distinto", () => {
    const list = [app({ url: "https://www.linkedin.com/jobs/view/3912345678/" })];
    expect(findApplication(list, { url: "https://ar.linkedin.com/jobs/view/qa-engineer-3912345678?trk=x" })?.id).toBe("a1");
  });
  it("sin link, junta empresa y puesto sin importar mayúsculas", () => {
    expect(findApplication([app()], { company: " acme ", role: "qa" })?.id).toBe("a1");
    expect(findApplication([app()], { company: "Acme", role: "Dev" })).toBeUndefined();
  });
});

describe("anotar lo que se adapta", () => {
  it("crea la postulación como «preparando» y no la duplica", () => {
    const first = trackApplication([], { company: "Acme", role: "QA", url: "", profileName: "QA" }, NOW);
    expect(first.created).toBe(true);
    expect(first.items[0].status).toBe("preparando");
    const again = trackApplication(first.items, { company: "ACME", role: "qa", url: "", profileName: "QA" }, NOW + 1);
    expect(again.created).toBe(false);
    expect(again.items).toHaveLength(1);
  });
  it("no anota nada si no hay empresa, puesto ni link", () => {
    expect(trackApplication([], { company: "", role: "", url: "", profileName: "" }, NOW).items).toHaveLength(0);
  });
});

describe("copia del CV usado", () => {
  it("guarda una copia independiente y la fecha", () => {
    const original = snap("QA Engineer");
    const out = withCvCopy(app(), original, "v1", NOW + 5);
    original.headline = "cambiado después";
    expect(out.cvCopy?.headline).toBe("QA Engineer");
    expect(out.versionId).toBe("v1");
    expect(out.cvCopyAt).toBe(NOW + 5);
  });
});

describe("qué hacer hoy", () => {
  it("avisa de lo vencido y de lo enviado hace más de una semana", () => {
    const list = [
      app({ id: "x", status: "enviada", sentDate: "2026-12-01" }),
      app({ id: "y", status: "entrevista", nextStep: "Llamar", nextDate: "2026-12-10" }),
      app({ id: "z", status: "rechazada" }),
    ];
    const out = todoItems(list, NOW);
    expect(out.map((t) => t.id).sort()).toEqual(["x", "y"]);
    expect(out[0].id).toBe("y");
  });
});

describe("revisión de seguimiento con IA", () => {
  it("manda solo puesto, empresa, estado, fechas y próximo paso", () => {
    const rows = reviewRows([app({ notes: "pedí USD 4000", contact: "María López", cvCopy: snap("secreto"), url: "https://x.com/j" })]).join("\n");
    expect(rows).toContain("QA");
    expect(rows).toContain("Acme");
    for (const leak of ["4000", "María", "secreto", "x.com"]) expect(rows).not.toContain(leak);
  });
});
