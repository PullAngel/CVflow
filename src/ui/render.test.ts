/**
 * Every step of Adaptar drawn to text with a real session behind it. There is
 * no browser here, so it does not prove how it looks: it proves that no screen
 * breaks and that each one says what it has to.
 */
import React, { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeAll, describe, expect, it } from "vitest";
import { JobAnalysisSchema, ProfessionalBaseSchema, ProfileSchema, type TailorStep } from "../core/domain/model";
import { checkedAnalysis } from "../core/tailor/pipeline";
import { buildItemCatalog, buildResume } from "../core/tailor/buildResume";
import { forReview, validateProposals } from "../core/tailor/proposals";
import { localChanges } from "../core/tailor/localChanges";
import { matchPosting } from "../core/match/posting";

// Server rendering reads the store's first state; the screens need the current one.
(React as { useSyncExternalStore: unknown }).useSyncExternalStore = (_: unknown, get: () => unknown) => get();

const base = ProfessionalBaseSchema.parse({
  personal: { fullName: "Dana Ferro", headline: "Tester QA" },
  experiences: [{ id: "j", role: "Tester QA", company: "Ámbar", startDate: "2023-01", achievements: [{ id: "a", text: "Participé en reuniones." }, { id: "b", text: "Validé datos con SQL." }] },
    { id: "k", role: "Cajera", company: "Luna", startDate: "2015-03", endUnknown: true }],
  skills: [{ id: "s", name: "SQL", category: "technical" }, { id: "x", name: "Kanban", category: "methodology", aliases: ["Scrum"] }],
  languages: [{ id: "l", name: "Inglés", level: "" }],
  equivalences: [{ id: "q", term: "consultas a bases", source: "Validé datos con SQL." }],
});
const profile = ProfileSchema.parse({ id: "p", name: "QA", createdAt: 0, updatedAt: 0 });
const rawText = "QA Analyst\nWe are looking for a tester to join our team and you will work with the product team.\nRequirements:\n- SQL\n- Kubernetes\n- Advanced English\n- Rotating shifts\nNice to have:\n- Docker";

let useApp: typeof import("../state/store")["useApp"];
let draw: (step: TailorStep) => string;

beforeAll(async () => {
  ({ useApp } = await import("../state/store"));
  const { TailorPage } = await import("./pages/Tailor");
  const job = { ...useApp.getState().session.job, rawText };
  const analysis = checkedAnalysis(JobAnalysisSchema.parse({ roleTitle: "QA Analyst" }), job, base, profile);
  const snapshot = buildResume(base, profile);
  const catalog = buildItemCatalog(base, profile);
  const checked = validateProposals([
    { kind: "rewrite-item", section: "experience", itemId: "j", description: "Con Scrum", before: "Participé en reuniones.", after: "Participé en reuniones de Scrum." },
    { kind: "rewrite-item", section: "experience", itemId: "j", description: "Con Kubernetes", before: "Participé en reuniones.", after: "Administré Kubernetes." },
  ], base, profile, catalog);
  const rows = matchPosting({ job, analysis, base, profile });
  const found = { ...checked, proposals: localChanges({ snapshot, rows, base, profile, catalog, title: "QA Analyst" }) };
  draw = (step) => {
    const nothing = () => undefined;
    useApp.setState((s) => ({ ...s, ready: true, base, profiles: [profile], selectedProfileId: "p", session: { ...s.session, step, job, analysis, baseSnapshot: snapshot, finalSnapshot: snapshot, ...forReview(found, false) } }));
    return renderToStaticMarkup(createElement(TailorPage, { onOpenSettings: nothing, onOpenBase: nothing, onImportCv: nothing })).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
  };
});

describe("pantallas de Adaptar", () => {
  it("el aviso: idioma, lo que puede dejar afuera y la cuenta por separado", () => {
    const text = draw("input");
    expect(text).toContain("El aviso está en inglés y este perfil hace el CV en español");
    expect(text).toContain("Puede dejarte afuera antes de que lean tu CV");
    expect(text).toMatch(/1 de 4 obligatorios/);
    expect(text).toMatch(/0 de 1 deseables/);
  });
  it("las preguntas: tres respuestas por requisito", () => {
    const text = draw("questions");
    expect(text).toContain("¿Tienes experiencia con Kubernetes?");
    for (const b of ["Sí, lo hice", "Lo estoy aprendiendo", "No"]) expect(text).toContain(b);
  });
  it("la revisión: primero lo que solo la persona puede confirmar, y lo frenado con su motivo", () => {
    const text = draw("review");
    expect(text.indexOf("Solo tú puedes confirmarlo")).toBeGreaterThan(0);
    expect(text).toContain("Tu línea dice: «Kanban»");
    expect(text).toContain("Cambios de orden");
    expect(text).toMatch(/Kubernetes&quot;, que no existe/);
  });
  it("la edición y la exportación, con dónde quedó cada requisito", () => {
    expect(draw("edit")).toContain("Vista previa");
    expect(draw("export")).toContain("Lo que pide el aviso, en este CV");
  });
});

describe("el resto de las pantallas", () => {
  it("Experiencia muestra lo que falta confirmar y lo confirmado", async () => {
    draw("input");
    const { BaseEditorPage } = await import("./pages/BaseEditor").then((m) => ({ BaseEditorPage: Object.values(m).find((x) => typeof x === "function") as never }));
    const text = renderToStaticMarkup(createElement(BaseEditorPage as never, { onOpenSettings: () => undefined, onImportClosed: () => undefined, openImport: false } as never)).replace(/<[^>]+>/g, " ");
    expect(text).toContain("falta la fecha de fin");
    expect(text).toContain("falta el nivel");
    expect(text).toContain("Lo que confirmaste (1)");
  });
});
