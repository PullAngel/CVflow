import { describe, expect, it } from "vitest";
import { buildRealisticBase, qaProfile, securityProfile, FIXTURE_IDS } from "./fixtures/realisticProfile";
import { buildResume } from "../tailor/buildResume";
import { formatMonthYear, formatPeriod } from "../tailor/dates";
import { compatibility, hasCompatibility } from "../tailor/compatibility";
import { proposalRisk, withAutoAcceptance } from "../tailor/proposals";
import { diffWords } from "../tailor/diff";
import { estimateLength } from "../export/estimate";
import { ChangeProposalSchema } from "../domain/model";

/* ------------------- the product thesis, on realistic data ----------------- */

describe("una base, dos CVs muy distintos", () => {
  const base = buildRealisticBase();

  it("el fixture valida contra el esquema del dominio", () => {
    // Guards against the fixture drifting from the schema: building it calls
    // .parse(), so any mismatched field type fails here rather than causing
    // a confusing failure inside an unrelated assertion.
    expect(() => buildRealisticBase()).not.toThrow();
    expect(() => qaProfile()).not.toThrow();
    expect(() => securityProfile()).not.toThrow();
  });

  it("produce un CV de QA en español y uno de ciberseguridad en inglés desde la misma base", () => {
    const qa = buildResume(base, qaProfile());
    const sec = buildResume(base, securityProfile());

    expect(qa.language).toBe("es");
    expect(sec.language).toBe("en");
    // The headline is the first line a recruiter reads; it must follow the profile.
    expect(qa.headline).toBe("Tester QA");
    expect(sec.headline).toBe("Junior Cybersecurity Analyst | QA Analyst");
    // Same person, same facts, one source.
    expect(qa.fullName).toBe(sec.fullName);
  });

  it("cada perfil excluye lo que no le sirve, sin borrar nada de la base", () => {
    const qa = buildResume(base, qaProfile());
    const sec = buildResume(base, securityProfile());

    const qaSkills = qa.sections.find((s) => s.sectionId === "skills")!.inline;
    expect(qaSkills).not.toContain("Metasploit");
    expect(qaSkills).toContain("SQL");

    const secExperience = sec.sections.find((s) => s.sectionId === "experience")!;
    expect(secExperience.items.some((i) => i.title.includes("Moda Andina"))).toBe(false);
    expect(secExperience.items.some((i) => i.title.includes("Mercado Sur Digital"))).toBe(true);

    // Nothing was destroyed: the base still holds everything.
    expect(base.skills.some((s) => s.name === "Metasploit")).toBe(true);
    expect(base.experiences.some((e) => e.company === "Moda Andina")).toBe(true);
  });

  it("editar la base se propaga a los dos perfiles a la vez", () => {
    const edited = structuredClone(base);
    const qaExp = edited.experiences.find((e) => e.id === FIXTURE_IDS.expQa)!;
    qaExp.role = "QA Engineer";

    for (const profile of [qaProfile(), securityProfile()]) {
      const snapshot = buildResume(edited, profile);
      const experience = snapshot.sections.find((s) => s.sectionId === "experience")!;
      expect(experience.items[0].title).toContain("QA Engineer");
    }
  });

  it("cada perfil ordena las habilidades según su prioridad", () => {
    const qa = buildResume(base, qaProfile());
    const sec = buildResume(base, securityProfile());
    expect(qa.sections.find((s) => s.sectionId === "skills")!.inline[0]).toBe("Testing funcional y de regresión");
    expect(sec.sections.find((s) => s.sectionId === "skills")!.inline[0]).toBe("OWASP Top 10");
  });
});

/* --------------------------------- dates ---------------------------------- */

describe("fechas localizadas", () => {
  it("convierte ISO a mes legible según el idioma del perfil", () => {
    expect(formatMonthYear("2023-10", "es")).toBe("Oct 2023");
    expect(formatMonthYear("2023-01", "en")).toBe("Jan 2023");
    expect(formatMonthYear("2023-09", "es")).toBe("Sep 2023"); // abreviatura estable
  });

  it("deja pasar años sueltos y texto libre sin destrozarlos", () => {
    expect(formatMonthYear("2022", "es")).toBe("2022");
    expect(formatMonthYear("verano 2021", "es")).toBe("verano 2021");
    expect(formatMonthYear("", "en")).toBe("");
  });

  it("un periodo que empieza y termina igual no se duplica", () => {
    expect(formatPeriod("2022", "2022", "es")).toBe("2022");
    expect(formatPeriod("2014", "2017", "es")).toBe("2014 – 2017");
  });

  it("un puesto actual se marca según el idioma", () => {
    expect(formatPeriod("2023-10", null, "es")).toBe("Oct 2023 – Actualidad");
    expect(formatPeriod("2023-10", null, "en")).toBe("Oct 2023 – Present");
  });

  it("el CV exportado nunca muestra el formato interno ISO", () => {
    const base = buildRealisticBase();
    for (const profile of [qaProfile(), securityProfile()]) {
      const snapshot = buildResume(base, profile);
      const subtitles = snapshot.sections.flatMap((s) => s.items.map((i) => i.subtitle));
      for (const subtitle of subtitles) {
        expect(subtitle).not.toMatch(/\d{4}-\d{2}/);
      }
    }
  });
});

/* ----------------------------- compatibility ------------------------------- */

describe("puntaje de compatibilidad", () => {
  it("calcula el porcentaje de requisitos respaldados por la base", () => {
    const fit = compatibility({ matched: ["SQL", "Postman", "Jira"], missing: ["Kubernetes"] });
    expect(fit.score).toBe(75);
    expect(fit.level).toBe("high");
    expect(fit.matched).toBe(3);
  });

  it("clasifica encaje medio y bajo", () => {
    expect(compatibility({ matched: ["a"], missing: ["b"] }).level).toBe("medium");
    expect(compatibility({ matched: ["a"], missing: ["b", "c", "d"] }).level).toBe("low");
  });

  it("no muestra puntaje cuando la oferta no arrojó requisitos", () => {
    expect(hasCompatibility({ matched: [], missing: [] })).toBe(false);
    expect(compatibility({ matched: [], missing: [] }).score).toBe(0);
  });
});

/* -------------------------------- risk ------------------------------------- */

describe("categorización de riesgo y pre-aceptación", () => {
  const proposal = (kind: string) =>
    ChangeProposalSchema.parse({ id: `p-${kind}`, kind, section: "skills", description: "d" });

  it("solo los reordenamientos son de bajo riesgo", () => {
    expect(proposalRisk("reorder-skills")).toBe("low");
    expect(proposalRisk("reorder-sections")).toBe("low");
    expect(proposalRisk("rewrite-item")).toBe("normal");
    expect(proposalRisk("rewrite-summary")).toBe("normal");
    expect(proposalRisk("exclude-item")).toBe("normal");
    expect(proposalRisk("include-item")).toBe("normal");
    expect(proposalRisk("trim-item")).toBe("normal");
  });

  it("pre-acepta reordenamientos y deja todo lo demás en pendiente", () => {
    const out = withAutoAcceptance([proposal("reorder-skills"), proposal("rewrite-item")], false);
    expect(out[0].status).toBe("accepted");
    expect(out[1].status).toBe("pending");
  });

  it("respeta la preferencia de revisar todo manualmente", () => {
    const out = withAutoAcceptance([proposal("reorder-skills")], true);
    expect(out[0].status).toBe("pending");
  });

  it("nunca pisa una decisión que el usuario ya tomó", () => {
    const rejected = { ...proposal("reorder-skills"), status: "rejected" as const };
    expect(withAutoAcceptance([rejected], false)[0].status).toBe("rejected");
  });
});

/* ------------------------------- word diff --------------------------------- */

describe("diff a nivel de palabra", () => {
  it("marca solo lo que cambió, no la frase entera", () => {
    const tokens = diffWords(
      "Pruebas básicas de APIs REST con Postman",
      "Pruebas de APIs REST con Postman y validación SQL",
    );
    const same = tokens.filter((t) => t.type === "same").map((t) => t.text).join("");
    expect(same).toContain("de APIs REST con Postman");
    expect(tokens.some((t) => t.type === "removed" && t.text.includes("básicas"))).toBe(true);
    expect(tokens.some((t) => t.type === "added" && t.text.includes("SQL"))).toBe(true);
  });

  it("reconstruye ambos textos exactamente, espacios incluidos", () => {
    const before = "Diseño y ejecución de casos de prueba";
    const after = "Diseño y ejecución de más de 100 casos de prueba";
    const tokens = diffWords(before, after);
    const rebuiltBefore = tokens.filter((t) => t.type !== "added").map((t) => t.text).join("");
    const rebuiltAfter = tokens.filter((t) => t.type !== "removed").map((t) => t.text).join("");
    expect(rebuiltBefore).toBe(before);
    expect(rebuiltAfter).toBe(after);
  });

  it("un texto sin cambios no produce ninguna marca", () => {
    const tokens = diffWords("mismo texto", "mismo texto");
    expect(tokens.every((t) => t.type === "same")).toBe(true);
  });
});

/* ----------------------------- length estimate ----------------------------- */

describe("estimador de longitud", () => {
  const inflate = (times: number) => {
    const base = buildRealisticBase();
    const exp = base.experiences[0];
    for (let i = 0; i < times; i++) {
      exp.achievements.push({
        id: `extra-${i}`,
        text: "Logro adicional razonablemente extenso para incrementar la longitud estimada del documento.",
        tags: [],
      });
    }
    return base;
  };

  /**
   * Doubles as a calibration guard. The CV this fixture is modelled on is a
   * dense single page in reality, so if this ever reports two, the layout
   * constants have drifted from the exporter and need revisiting.
   */
  it("un CV realista de una página se estima en una página", () => {
    const est = estimateLength(buildResume(buildRealisticBase(), qaProfile()), 1);
    expect(est.pages).toBe(1);
    expect(est.overflows).toBe(false);
  });

  it("más contenido nunca reduce la estimación", () => {
    const sizes = [0, 10, 30, 60].map((n) => estimateLength(buildResume(inflate(n), qaProfile()), 1).lines);
    for (let i = 1; i < sizes.length; i++) {
      expect(sizes[i]).toBeGreaterThan(sizes[i - 1]);
    }
  });

  it("detecta el desborde y satura el indicador en vez de pasarse", () => {
    const est = estimateLength(buildResume(inflate(60), qaProfile()), 1);
    expect(est.pages).toBeGreaterThan(1);
    expect(est.overflows).toBe(true);
    expect(est.fill).toBe(1);
  });

  it("el límite de páginas del perfil decide si algo desborda", () => {
    const snapshot = buildResume(inflate(20), qaProfile());
    const tight = estimateLength(snapshot, 1);
    const roomy = estimateLength(snapshot, 3);
    expect(tight.overflows).toBe(true);
    expect(roomy.overflows).toBe(false);
    expect(tight.pages).toBe(roomy.pages); // el contenido no cambió, solo el límite
  });
});
