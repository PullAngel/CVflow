import { describe, expect, it } from "vitest";
import { applyProposals, validateProposals } from "../tailor/proposals";
import { supportedKeywords } from "../tailor/evidence";
import { buildItemCatalog, buildResume } from "../tailor/buildResume";
import { buildDemoBase, buildDemoProfiles } from "../demo/demoData";
import type { ChangeProposal } from "../domain/model";

const base = buildDemoBase();
const [profile] = buildDemoProfiles();

const raw = (over: Partial<ChangeProposal>): Partial<ChangeProposal> => ({
  kind: "rewrite-summary",
  section: "summary",
  description: "Cambio de prueba",
  before: "",
  after: "",
  ...over,
});

describe("validateProposals (firewall anti-invención)", () => {
  it("acepta propuestas que solo usan vocabulario de la base", () => {
    const { proposals, discarded } = validateProposals(
      [raw({ after: "QA Engineer con experiencia en Playwright, Postman y SQL." })],
      base, profile,
    );
    expect(proposals).toHaveLength(1);
    expect(discarded).toHaveLength(0);
  });

  it("descarta propuestas que introducen tecnología inexistente en la base", () => {
    const { proposals, discarded } = validateProposals(
      [raw({ after: "Experto en Kubernetes y despliegues en AWS." })],
      base, profile,
    );
    expect(proposals).toHaveLength(0);
    expect(discarded).toHaveLength(1);
    expect(discarded[0].why).toMatch(/no existe en tu experiencia/i);
  });

  it("descarta propuestas con palabras prohibidas del perfil", () => {
    const strict = { ...profile, rules: { ...profile.rules, forbiddenWords: ["sinergia"] } };
    const { discarded } = validateProposals(
      [raw({ after: "Aporto sinergia al equipo de QA con SQL." })],
      base, strict,
    );
    expect(discarded).toHaveLength(1);
    expect(discarded[0].why).toMatch(/prohibida/i);
  });

  it("sigue detectando invención aunque la base tenga una entrada en blanco", () => {
    // Una habilidad con nombre vacío o de solo espacios es fácil de crear sin
    // querer en el editor de la base. No debe desarmar el firewall.
    const sucia = {
      ...base,
      skills: [
        ...base.skills,
        { id: "blank", name: "   ", category: "technical" as const, tags: [], group: "", aliases: [] },
      ],
    };
    const { proposals, discarded } = validateProposals(
      [raw({ after: "Experto en Kubernetes y despliegues en AWS." })],
      sucia, profile,
    );
    expect(proposals).toHaveLength(0);
    expect(discarded).toHaveLength(1);
  });

  it.each([
    "Experto en Kubernetes.",
    "Automatización con Selenium, Cypress y Jenkins.",
    "Desarrollo en Python y despliegues con Docker sobre Azure.",
    "experiencia en docker y kubernetes",
    "Reduje los defectos un 90% en un equipo de 25 personas.",
    "Desarrollo en JavaScript y Java.",
  ])("descarta invenciones: %s", (after) => {
    const { proposals } = validateProposals([raw({ after })], base, profile);
    expect(proposals).toHaveLength(0);
  });

  it("el 'before' que escribe la IA no sirve como prueba", () => {
    const { proposals } = validateProposals(
      [raw({ before: "Kubernetes", after: "Trabajo con Kubernetes." })], base, profile,
    );
    expect(proposals).toHaveLength(0);
  });

  it("acepta lo que el usuario respondió, no lo que la IA preguntó", () => {
    const after = "Pruebas sobre contenedores Docker.";
    const ask = (answer: string) =>
      validateProposals([raw({ after })], base, profile, undefined, `P: ¿Usas Docker?\nR: ${answer}`).proposals;
    expect(ask("(sin respuesta)")).toHaveLength(0);
    expect(ask("Sí, Docker en mi último proyecto")).toHaveLength(1);
  });

  it("marca las inflaciones de rol sin palabras técnicas nuevas", () => {
    const { proposals } = validateProposals(
      [raw({ after: "Lideré las pruebas con SQL." })], base, profile,
    );
    expect(proposals[0].warnings).toContain("Lideré");
  });

  it("los metadatos ATS solo llevan palabras clave respaldadas", () => {
    expect(supportedKeywords(["SQL", "Kubernetes", "Playwright"], base)).toEqual(["SQL", "Playwright"]);
  });

  it("limita la cantidad de propuestas a maxAutoChanges", () => {
    const capped = { ...profile, rules: { ...profile.rules, maxAutoChanges: 2 } };
    const many = Array.from({ length: 5 }, (_, i) =>
      raw({ description: `Cambio ${i}`, after: "Perfil QA con SQL." }));
    const { proposals } = validateProposals(many, base, capped);
    expect(proposals).toHaveLength(2);
  });
});

describe("applyProposals (aplicación determinista y local)", () => {
  const snapshot = buildResume(base, profile);

  it("solo aplica propuestas aceptadas o editadas", () => {
    const { proposals } = validateProposals(
      [raw({ after: "Nuevo resumen con SQL y Playwright." })], base, profile,
    );
    const rejected = applyProposals(snapshot, proposals.map((p) => ({ ...p, status: "rejected" as const })));
    expect(rejected.sections[0].items[0].body).toBe(snapshot.sections[0].items[0].body);

    const accepted = applyProposals(snapshot, proposals.map((p) => ({ ...p, status: "accepted" as const })));
    expect(accepted.sections[0].items[0].body).toBe("Nuevo resumen con SQL y Playwright.");
  });

  it("reordena habilidades sin perder ni inventar elementos", () => {
    const { proposals } = validateProposals(
      [raw({
        kind: "reorder-skills", section: "skills",
        description: "Prioricé Playwright",
        orderedList: ["Playwright", "SQL", "Herramienta Inventada"],
      })],
      base, profile,
    );
    const next = applyProposals(snapshot, proposals.map((p) => ({ ...p, status: "accepted" as const })));
    const inline = next.sections.find((s) => s.sectionId === "skills")!.inline;
    expect(inline[0]).toBe("Playwright");
    expect(inline).not.toContain("Herramienta Inventada");
    expect(inline).toHaveLength(snapshot.sections.find((s) => s.sectionId === "skills")!.inline.length);
  });

  it("no muta el snapshot original (función pura)", () => {
    const frozen = JSON.stringify(snapshot);
    const { proposals } = validateProposals(
      [raw({ after: "Resumen alterado con SQL." })], base, profile,
    );
    applyProposals(snapshot, proposals.map((p) => ({ ...p, status: "accepted" as const })));
    expect(JSON.stringify(snapshot)).toBe(frozen);
  });

  it("include-item inserta el contenido REAL de la base desde el catálogo, nunca texto de la IA", () => {
    const excluded = base.experiences[2]; // experiencia de retail
    const restricted = { ...profile, overrides: [{ itemId: excluded.id, include: false, textOverride: "" }] };
    const snap = buildResume(base, restricted);
    const catalog = buildItemCatalog(base, restricted);

    const { proposals, discarded } = validateProposals(
      [
        raw({ kind: "include-item", section: "experience", itemId: excluded.id, description: "Incluí la experiencia en retail" }),
        raw({ kind: "include-item", section: "experience", itemId: "id-inexistente", description: "Incluí algo inventado" }),
      ],
      base, restricted, catalog,
    );
    expect(proposals).toHaveLength(1);
    expect(discarded).toHaveLength(1); // el id inexistente se descarta

    const next = applyProposals(snap, proposals.map((p) => ({ ...p, status: "accepted" as const })), catalog);
    const exp = next.sections.find((s) => s.sectionId === "experience")!;
    const inserted = exp.items.find((i) => i.id === excluded.id);
    expect(inserted).toBeDefined();
    expect(inserted!.title).toContain(excluded.company); // contenido real de la base
  });
});
