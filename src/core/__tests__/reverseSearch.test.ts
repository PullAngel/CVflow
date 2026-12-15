/** Search the web for postings that fit the CVs, then pick the closest CV. */
import { describe, expect, it } from "vitest";
import { ProfileSchema, PreferencesSchema } from "../domain/model";
import { buildDemoBase, buildDemoProfiles } from "../demo/demoData";
import { buildSearchPrompt, distinctAngles, parseFound, pickAngles, searchAngles } from "../search/reverseSearch";
import { DEFAULT_FILTERS, readFilters, type SearchFilters } from "../search/filters";

const base = buildDemoBase();
const [qa, en] = buildDemoProfiles();
const today = new Date("2026-12-15");
const NOW = new Date(2026, 11, 15, 12).getTime();
const prefs = PreferencesSchema.parse({ modes: ["remote"] });

describe("qué se busca", () => {
  it("sale un enfoque por cada CV, con rol, habilidades y nivel", () => {
    const angles = searchAngles(base, [qa, en], today);
    expect(angles.map((a) => a.profileId)).toEqual([qa.id, en.id]);
    expect(angles[0].title).toBeTruthy();
    expect(angles[0].skills.length).toBeGreaterThan(0);
    expect(angles[0].skills.length).toBeLessThanOrEqual(6);
    expect(["junior", "semi", "senior"]).toContain(angles[0].seniority);
  });

  it("busca por lo técnico, no por habilidades blandas", () => {
    const soft = base.skills.filter((s) => s.category === "soft").map((s) => s.name);
    expect(soft.length).toBeGreaterThan(0);
    for (const angle of searchAngles(base, [qa, en], today)) {
      for (const name of soft) expect(angle.skills).not.toContain(name);
    }
  });

  it("dos CV casi iguales se buscan una sola vez", () => {
    const twin = ProfileSchema.parse({ ...qa, id: "gemelo", name: "QA copia" });
    const all = searchAngles(base, [qa, twin, en], today);
    const distinct = distinctAngles(all);
    expect(all).toHaveLength(3);
    expect(distinct.length).toBeLessThan(all.length);
    expect(distinct.find((a) => a.profileId === qa.id)).toBeTruthy();
  });
});

describe("lo que sale hacia la búsqueda web", () => {
  const prompt = buildSearchPrompt(distinctAngles(searchAngles(base, [qa, en], today)), prefs)
    .map((m) => m.content).join("\n");

  it("no lleva nombre, contacto, empresas ni instituciones", () => {
    const leaks = [
      base.personal.fullName, base.personal.email, base.personal.phone, base.personal.location,
      ...base.experiences.map((e) => e.company),
      ...base.education.map((e) => e.institution),
      ...base.certifications.map((c) => c.issuer),
    ].filter((v) => v && v.trim());
    expect(leaks.length).toBeGreaterThan(3);
    for (const leak of leaks) expect(prompt).not.toContain(leak);
  });

  it("sí lleva lo que se necesita para buscar", () => {
    expect(prompt).toContain(searchAngles(base, [qa], today)[0].skills[0]);
    expect(prompt).toMatch(/remot/i);
    expect(prompt).toMatch(/JSON/);
  });
});

describe("lo que vuelve de la búsqueda", () => {
  const sources = [{ url: "https://empleos.test/qa-ssr?utm=1", title: "QA Ssr" }, { url: "https://otro.test/x/", title: "Otro" }];
  const raw = [
    { title: "QA Ssr", company: "Acme", url: "https://empleos.test/qa-ssr", why: "Pruebas automatizadas con Postman y SQL", requirements: ["Postman", "SQL"], postedAt: "2026-12-10", status: "open" },
    { title: "Inventada", company: "Fantasma", url: "https://no-vino-de-la-busqueda.test/1", why: "x", requirements: [] },
    { title: "Sin enlace", company: "Z", url: "", why: "y", requirements: [] },
    { title: "Otro", company: "B", url: "https://otro.test/x", why: "Cobol y mainframe", requirements: ["COBOL"], postedAt: "2026-12-01", status: "unknown" },
  ];
  const found = parseFound(raw, sources, base, [qa, en], { now: NOW }).jobs;

  it("solo muestra lo que la búsqueda realmente devolvió", () => {
    expect(found.map((f) => f.title).sort()).toEqual(["Otro", "QA Ssr"]);
  });

  it("ordena por encaje y dice con qué CV encaja mejor", () => {
    expect(found[0].title).toBe("QA Ssr");
    expect(found[0].bestProfileId).toBe(qa.id);
    expect(found[0].score).toBeGreaterThan(found[1].score ?? -1);
  });

  it("oculta lo cerrado, lo sin fecha y lo más viejo que el filtro, y cuenta cuánto ocultó", () => {
    const entry = (title: string, extra: Record<string, unknown>) =>
      ({ title, company: "C", url: `https://empleos.test/${title}`, why: "QA", requirements: [], ...extra });
    const list = [
      entry("vigente", { postedAt: "2026-12-12", status: "open" }),
      entry("cerrado", { postedAt: "2026-12-12", status: "closed" }),
      entry("sinfecha", { postedAt: "", status: "open" }),
      entry("viejo", { postedAt: "2026-10-01", status: "open" }),
      entry("dice-cerrado", { postedAt: "2026-12-12", status: "unknown", why: "Esta búsqueda ya no acepta postulaciones" }),
    ];
    const srcs = list.map((j) => ({ url: j.url as string, title: "" }));
    const out = parseFound(list, srcs, base, [qa], { now: NOW });
    expect(out.jobs.map((j) => j.title)).toEqual(["vigente"]);
    expect(out.hidden).toBe(4);
    expect(parseFound(list, srcs, base, [qa], { now: NOW, maxAge: 7 }).jobs).toHaveLength(1);
    expect(parseFound(list, srcs, base, [qa], { now: NOW, maxAge: 7 }).jobs[0].postedAt).toBe("2026-12-12");
  });

  it("una respuesta que no es lista no rompe nada", () => {
    expect(parseFound({ nada: true }, sources, base, [qa]).jobs).toEqual([]);
    expect(parseFound([{ sin: "forma" }], sources, base, [qa]).jobs).toEqual([]);
  });
});

describe("filtros de la búsqueda", () => {
  const prompt = (filters: Partial<SearchFilters>) =>
    buildSearchPrompt(distinctAngles(searchAngles(base, [qa, en], today)), prefs, { ...DEFAULT_FILTERS, ...filters }, NOW)
      .map((m) => m.content).join("\n");

  it("lo que escribes llega a la búsqueda: palabras clave, ubicación, nivel y antigüedad", () => {
    const text = prompt({ keywords: "Cypress, ciberseguridad", location: "Córdoba", level: "Semi senior", maxAge: 15 });
    expect(text).toContain("Cypress, ciberseguridad");
    expect(text).toContain("Córdoba");
    expect(text).toContain("Semi senior");
    expect(text).toContain("últimos 15 días");
    expect(text).toContain("2026-12-15");
  });
  it("sin filtros no pide ubicación, aunque tu CV tenga una", () => {
    const text = prompt({});
    expect(text).not.toContain("UBICACIÓN");
    expect(text).not.toContain(base.personal.location);
  });
  it("la modalidad marcada pisa a la de tus preferencias", () => {
    expect(prompt({ modes: ["onsite"] })).toMatch(/presencial/);
    expect(prompt({ modes: ["onsite"] })).not.toMatch(/remoto/);
  });
  it("la lista de perfiles marcados deja afuera al resto", () => {
    expect(pickAngles(searchAngles(base, [qa, en], today), { ...DEFAULT_FILTERS, profileIds: [en.id] }).map((a) => a.profileId)).toEqual([en.id]);
  });
  it("lo guardado en disco que viene roto vuelve a lo normal", () => {
    expect(readFilters({ maxAge: 999, level: "Dios", modes: ["remote", "volando"], keywords: 5 })).toEqual({ ...DEFAULT_FILTERS, modes: ["remote"] });
    expect(readFilters("basura")).toEqual(DEFAULT_FILTERS);
  });
});
