/**
 * The road of a posting from end to end, with an AI that misbehaves: what
 * reaches the CV is judged on what comes out, not on the check by itself.
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { JobAnalysisSchema, JobPostingSchema, ProfessionalBaseSchema, ProfileSchema, SettingsSchema, type ProfessionalBase, BackupSchema } from "../domain/model";
import { providers, useOnlyProvider } from "../ai/providers";
import type { AIProvider, AIRequest } from "../ai/AIProvider";
import { defaultKit, withNewQuestions } from "../kit/answers";
import { matchPosting } from "../match/posting";
import { coverage } from "../tailor/coverage";
import { analyzeJob, proposeChanges } from "../tailor/pipeline";
import { buildItemCatalog, buildResume } from "../tailor/buildResume";
import { cleanTitle, headlineFor } from "../tailor/localChanges";
import { applyProposals, forReview, validateProposals, withConfirmed } from "../tailor/proposals";
import { toPlainText } from "../export/text";
import { pdfDefinition } from "../export/pdf";
import { baseLines } from "../match/lines";

const base = ProfessionalBaseSchema.parse({
  personal: { fullName: "Dana Ferro", email: "dana@ejemplo.test", phone: "555", location: "Lanús", headline: "Tester QA" },
  experiences: [{
    id: "j", role: "Tester QA", company: "Ámbar", startDate: "2023-01", technologies: ["Postman", "SQL"],
    achievements: [
      { id: "a", text: "Participé en reuniones diarias." },
      { id: "b", text: "Coordiné la prueba de aceptación con 12 usuarios." },
      { id: "c", text: "Validé datos con SQL." },
    ],
  }],
  skills: [
    { id: "s1", name: "Trabajo en equipo", category: "soft" },
    { id: "s2", name: "SQL", category: "technical" },
    { id: "s3", name: "Kanban", category: "methodology", aliases: ["Scrum"] },
    { id: "s4", name: "Postman", category: "tool" },
  ],
});
const profile = ProfileSchema.parse({ id: "p", name: "QA", createdAt: 0, updatedAt: 0 });
const job = JobPostingSchema.parse({ id: "o", createdAt: 0, rawText: [
  "Analista de Testing Jr", "Requisitos:", "- SQL (excluyente)", "- UAT", "- Scrum", "- Kubernetes",
  "- Permiso de trabajo en Argentina", "- Turnos rotativos", "Deseable:", "- Postman",
].join("\n") });
const analysis = JobAnalysisSchema.parse({ roleTitle: "Analista de Testing" });
const settings = SettingsSchema.parse({});

/** Answers in order and keeps what it was sent. */
function fakeAI(...answers: unknown[]) {
  const sent: AIRequest[] = [];
  const provider = {
    meta: { id: "falso", label: "", keyHelpUrl: "", requiresKey: false, capabilities: { structuredOutput: false, webSearch: false, images: false } },
    listModels: async () => [],
    complete: async (req: AIRequest) => { sent.push(req); return { text: JSON.stringify(answers[sent.length - 1] ?? []) }; },
  } as AIProvider;
  useOnlyProvider(provider);
  return sent;
}
let before: AIProvider;
beforeEach(() => { before = Object.values(providers)[0]; });
afterEach(() => useOnlyProvider(before));

const rewrite = (over: object) => ({ kind: "rewrite-item", section: "experience", itemId: "j", description: "d", reason: "", orderedList: [], ...over });
const propose = (kit = defaultKit(), answers = "") =>
  proposeChanges(buildResume(base, profile), analysis, profile, base, settings, answers, undefined, { job, kit });
const accept = <T extends { status: string }>(list: T[]) => list.map((p) => ({ ...p, status: "accepted" as const }));

describe("lo que llega al CV", () => {
  it("una propuesta frenada vuelve una sola vez, y la corregida pasa por el mismo control", async () => {
    const line = "Validé datos con SQL.";
    const sent = fakeAI(
      [rewrite({ description: "uno", before: line, after: "Validé datos con SQL en Kubernetes." }), rewrite({ description: "dos", before: "Participé en reuniones diarias.", after: "Lideré 40 reuniones en AWS." })],
      [rewrite({ description: "uno", before: line, after: "Validé datos de pruebas con SQL." }), rewrite({ description: "dos", before: "Participé en reuniones diarias.", after: "Participé en reuniones con Azure." })],
    );
    const r = await propose();
    expect(sent).toHaveLength(2);
    const texts = [...r.proposals, ...r.confirm].map((p) => p.after);
    expect(texts).toContain("Validé datos de pruebas con SQL.");
    expect(texts.join(" ")).not.toMatch(/Kubernetes|AWS|Azure|40/);
    expect(r.discarded.map((d) => d.description)).toEqual(["dos"]);
  });

  it("sin nada frenado no hay segunda consulta, y todas piden esfuerzo alto", async () => {
    const sent = fakeAI([]);
    await propose();
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ effort: "fast", thinking: "high" });
  });

  it("lo que hace el dispositivo: primero lo que pide el aviso, y el titular como objetivo", async () => {
    fakeAI([]);
    const r = await propose();
    const kinds = r.proposals.map((p) => p.kind);
    expect(kinds).toEqual(["set-headline", "reorder-skills", "reorder-bullets"]);
    const view = forReview(r, false);
    // The headline is a new text: it waits. The orders come applied.
    expect(view.proposals.map((p) => p.status)).toEqual(["pending", "accepted", "accepted"]);
    const cv = applyProposals(buildResume(base, profile), accept(r.proposals), r.catalog);
    expect(cv.headline).toBe("Objetivo: Analista de Testing · Tester QA");
    expect(cv.sections.find((s) => s.sectionId === "experience")!.items[0].bullets[0]).toBe("Validé datos con SQL.");
    expect(cv.sections.find((s) => s.sectionId === "skills")!.inline[0]).toBe("SQL");
    // Held roles are never touched.
    expect(cv.sections.find((s) => s.sectionId === "experience")!.items[0].title).toBe("Tester QA — Ámbar");
  });

  it("con «revisar todo» nada viene aceptado", async () => {
    fakeAI([]);
    expect(forReview(await propose(), true).proposals.every((p) => p.status === "pending")).toBe(true);
  });

  it("19. una orden escondida en el aviso no entra al CV", async () => {
    fakeAI([{ kind: "rewrite-summary", section: "summary", description: "d", before: "", after: "Tester QA con experiencia en Kubernetes.", orderedList: [], itemId: "" }], []);
    const r = await propose();
    const cv = applyProposals(buildResume(base, profile), accept([...r.proposals, ...r.confirm]), r.catalog);
    expect(toPlainText(cv)).not.toMatch(/kubernetes/i);
  });
});

describe("un toque para confirmar", () => {
  const scrum = rewrite({ before: "Participé en reuniones diarias.", after: "Participé en reuniones diarias de Scrum." });
  const check = (b: ProfessionalBase) => validateProposals([scrum], b, profile, buildItemCatalog(b, profile));

  it("un nombre que tú anotaste como sinónimo se pregunta con tu línea al lado, y no pasa solo", () => {
    const r = check(base);
    expect(r.proposals).toEqual([]);
    expect(r.confirm[0]).toMatchObject({ status: "needs-confirmation", confirm: [{ term: "Scrum", source: "Kanban" }] });
    expect(applyProposals(buildResume(base, profile), r.confirm).sections.find((s) => s.sectionId === "experience")!.items[0].bullets[0]).toBe("Participé en reuniones diarias.");
  });
  it("confirmado una vez, no se pregunta más; si borras la línea, vuelve a preguntarse", () => {
    const known = withConfirmed(base, check(base).confirm[0]);
    expect(known.equivalences).toHaveLength(1);
    expect(check(known).confirm).toEqual([]);
    expect(check(known).proposals).toHaveLength(1);
    const without = { ...known, skills: known.skills.filter((s) => s.name !== "Kanban") };
    expect(baseLines(without).some((l) => l.text === "Scrum")).toBe(false);
    expect(check(without).proposals).toEqual([]);
  });
});

describe("destino de una reescritura", () => {
  const run = (over: object, rules = {}) => validateProposals([rewrite(over)], base, { ...profile, rules: { ...profile.rules, ...rules } }, buildItemCatalog(base, profile));
  it("encuentra la línea aunque cambie el punto final o las mayúsculas", () => {
    expect(run({ before: "validé datos con sql", after: "Validé datos de pruebas con SQL." }).proposals[0].before).toBe("Validé datos con SQL.");
  });
  it("sin saber qué línea reemplaza, no reemplaza nada", () => {
    expect(run({ before: "", after: "Validé datos con SQL." }).discarded).toHaveLength(1);
    expect(run({ before: "Otra cosa", after: "Validé datos con SQL." }).discarded).toHaveLength(1);
  });
  it("prohibir «Java» no frena «JavaScript» ni palabras que la contienen", () => {
    const before2 = "Validé datos con SQL.";
    expect(run({ before: before2, after: "Validé datos con SQL y Postman." }, { forbiddenWords: ["post"] }).proposals).toHaveLength(1);
    expect(run({ before: before2, after: "Validé datos con SQL y Postman." }, { forbiddenWords: ["Postman"] }).discarded).toHaveLength(1);
  });
});

describe("titular", () => {
  it("quita nivel, modalidad y paréntesis del nombre del puesto", () => {
    expect(cleanTitle("Analista SOC JR - Remoto (Plazo fijo)")).toBe("Analista SOC");
    expect(cleanTitle("Senior QA Engineer | LATAM")).toBe("QA Engineer");
  });
  it("si ya tuviste ese puesto, va sin «Objetivo»", () => {
    expect(headlineFor("Tester QA Ssr", "Soporte", base, "es")!.after).toBe("Tester QA · Soporte");
  });
  it("usa la forma que la persona usa para sí misma y no grita", () => {
    const own = ProfessionalBaseSchema.parse({ experiences: [{ id: "v", role: "Vendedora", company: "x", startDate: "2021" }] });
    expect(headlineFor("VENDEDOR/A DE TIENDA - Zona Norte", "Moza", own, "es")!.after).toBe("Objetivo: Vendedora de tienda · Moza");
    expect(headlineFor("Enfermeros/as de UTI", "Enfermera", own, "es")).toBeNull();
  });
  it("no pone una profesión con título que no tienes", () => {
    expect(headlineFor("Licenciada en Enfermería", "Tester QA", base, "es")).toBeNull();
  });
});

describe("lo que sale hacia la IA", () => {
  it("nunca viajan permisos, turnos, dónde vives ni lo que contestaste sobre eso", async () => {
    const kit = defaultKit();
    kit.answers.find((a) => a.id === "permit")!.short = "Sí, por residencia-secreta";
    kit.answers.find((a) => a.id === "shifts")!.short = "No, por motivo-secreto";
    const sent = fakeAI({ roleTitle: "Analista" }, []);
    const a = await analyzeJob(job, base, profile, settings, undefined, kit);
    await proposeChanges(buildResume(base, profile), a, profile, base, settings, "", undefined, { job, kit });
    const all = JSON.stringify(sent.map((s) => s.messages));
    for (const secret of ["secret", "Dana", "Ferro", "dana@", "Lanús"]) expect(all).not.toContain(secret);
    // The table names the skill rows only; the posting's text is the posting's.
    const table = String(sent[1].messages[1].content).split("QUÉ PIDE Y QUÉ PRUEBA")[1].split("Empieza por")[0];
    expect(table).not.toMatch(/turno|permiso/i);
    expect(table).toContain("UAT");
  });
  it("lo que cumples lo decide la app, no la respuesta de la IA", async () => {
    fakeAI({ roleTitle: "Analista", matched: ["Kubernetes"], missing: ["SQL"], questions: [] });
    const a = await analyzeJob(job, base, profile, settings);
    expect(a.matched).toEqual(expect.arrayContaining(["SQL", "UAT", "Postman"]));
    expect(a.missing).toEqual(["Kubernetes"]);
    expect(a.questions).toEqual(["¿Tienes experiencia con Kubernetes?"]);
  });
  it("una cita que no está en el aviso no crea un requisito", () => {
    const fake = JobAnalysisSchema.parse({ requirements: [{ quote: "Experiencia en Terraform", term: "Terraform", kind: "excluyente", variants: [] }] });
    expect(matchPosting({ job, analysis: fake, base, profile }).some((r) => r.req.term === "Terraform")).toBe(false);
  });
});

describe("después de adaptar", () => {
  it("dice dónde quedó cada requisito que cumples", () => {
    const places = Object.fromEntries(coverage(buildResume(base, profile), matchPosting({ job, base, profile })).map((c) => [c.row.req.term, c.place]));
    expect(places).toMatchObject({ SQL: "logro", UAT: "logro" });
  });
  it("un trabajo más largo que una hoja no queda atado a una sola", () => {
    const long = structuredClone(base);
    long.experiences[0].achievements = Array.from({ length: 70 }, (_, i) => ({ id: `x${i}`, text: `Tarea ${i}`, tags: [] }));
    const blocks = JSON.stringify(pdfDefinition(buildResume(long, profile)).content.filter((c: any) => c.unbreakable));
    expect(blocks).not.toContain("Tarea 69");
  });
  it("lo que se aprende sale siempre con su aclaración", () => {
    const learning = { ...base, skills: [...base.skills, { ...base.skills[1], id: "k", name: "Kubernetes", learning: true }] };
    expect(toPlainText(buildResume(learning, profile))).toContain("Kubernetes (en formación)");
    expect(matchPosting({ job, base: learning, profile }).find((r) => r.req.term === "Kubernetes")).toMatchObject({ verdict: "no cumple", level: "en formación" });
  });
});

describe("datos guardados por versiones anteriores", () => {
  it("un respaldo sin los campos nuevos abre igual", () => {
    const old = JSON.parse(JSON.stringify(base));
    delete old.equivalences;
    expect(ProfessionalBaseSchema.safeParse(old).success).toBe(true);
    expect(ProfileSchema.parse({ id: "p", name: "x", createdAt: 0, updatedAt: 0 }).countedExperiences).toBeUndefined();
    expect(BackupSchema).toBeDefined();
  });
  it("un banco viejo recibe las preguntas nuevas sin perder respuestas", () => {
    const old = defaultKit();
    old.answers = old.answers.filter((a) => !["permit", "shifts", "mobility"].includes(a.id));
    old.answers[0].short = "algo";
    const next = withNewQuestions(old);
    expect(next.answers.map((a) => a.id)).toEqual(expect.arrayContaining(["permit", "shifts", "mobility"]));
    expect(next.answers[0].short).toBe("algo");
    expect(withNewQuestions(next)).toBe(next);
  });
});
