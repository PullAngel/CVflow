/** Buscar ofertas en varias fuentes: una búsqueda por grupo, sin repetidos. */
import { afterAll, describe, expect, it } from "vitest";
import { PreferencesSchema, SettingsSchema } from "../domain/model";
import { buildDemoBase, buildDemoProfiles } from "../demo/demoData";
import { buildSearchPrompt, mergeFound, pageKey, parseFound, type FoundJob } from "../search/reverseSearch";
import { DEFAULT_FILTERS, readFilters } from "../search/filters";
import { engineLinks, pickSources, SEARCH_SOURCES, siteName } from "../search/sources";
import { getProvider, useOnlyProvider } from "../ai/providers";
import { geminiProvider } from "../ai/providers/gemini";
import { AIProviderError, type AIProvider, type AIRequest } from "../ai/AIProvider";
import { searchJobs } from "../tailor/pipeline";

const base = buildDemoBase();
const profiles = buildDemoProfiles();
const prefs = PreferencesSchema.parse({});
const today = new Date().toISOString().slice(0, 10);

const job = (over: Partial<FoundJob>): FoundJob => ({
  title: "QA Analyst", company: "Acme", url: "https://empleos.test/1", summary: "", postedAt: today, status: "open",
  bestProfileId: "", bestProfileName: "", score: 50, ...over,
});

describe("fuentes", () => {
  it("cubre LinkedIn, al menos 5 portales y la web general; sin marcar nada busca en todas", () => {
    const text = SEARCH_SOURCES.map((s) => s.where).join(" ");
    for (const site of ["linkedin.com/jobs", "bumeran", "zonajobs", "computrabajo", "indeed", "glassdoor", "getonbrd"]) {
      expect(text.toLowerCase()).toContain(site);
    }
    expect(text).toContain("Google o DuckDuckGo");
    expect(pickSources([])).toHaveLength(SEARCH_SOURCES.length);
    expect(pickSources(["linkedin"]).map((s) => s.id)).toEqual(["linkedin"]);
  });

  it("cada búsqueda recibe solo su grupo de sitios", () => {
    const [linkedin, portales] = SEARCH_SOURCES;
    const a = buildSearchPrompt([], prefs, { ...DEFAULT_FILTERS, keywords: "QA" }, Date.now(), linkedin)[0].content;
    const b = buildSearchPrompt([], prefs, { ...DEFAULT_FILTERS, keywords: "QA" }, Date.now(), portales)[0].content;
    expect(a).toContain("SOLO en LinkedIn");
    expect(a).not.toContain("Bumeran");
    expect(b).toContain("Bumeran");
    expect(b).not.toContain("SOLO en LinkedIn");
  });

  it("nombra el sitio donde se vio el aviso", () => {
    expect(siteName("https://ar.linkedin.com/jobs/view/123")).toBe("LinkedIn");
    expect(siteName("https://www.bumeran.com.ar/empleos/qa-1.html")).toBe("Bumeran");
    expect(siteName("https://ar.computrabajo.com/ofertas-de-trabajo/x")).toBe("Computrabajo");
    expect(siteName("https://jobs.lever.co/acme/1")).toBe("Lever");
    expect(siteName("https://careers.acme.test/qa")).toBe("careers.acme.test");
  });

  it("los filtros guardados sin fuentes, o con fuentes que no existen, siguen cargando", () => {
    expect(readFilters({ keywords: "QA" }).sources).toEqual([]);
    expect(readFilters({ sources: ["linkedin", "inventada", 3] }).sources).toEqual(["linkedin"]);
  });

  it("los enlaces para el navegador llevan solo los términos de búsqueda", () => {
    const links = engineLinks("QA Analyst SQL", "Buenos Aires");
    expect(links.map((l) => l.label)).toEqual(["Google", "DuckDuckGo", "LinkedIn Empleos", "Indeed"]);
    expect(links[0].url).toBe("https://www.google.com/search?q=QA%20Analyst%20SQL%20empleo%20Buenos%20Aires");
    expect(links.every((l) => l.url.startsWith("https://"))).toBe(true);
    expect(engineLinks("  ", "Buenos Aires")).toEqual([]);
  });
});

describe("sin repetidos", () => {
  it("los parámetros de seguimiento no cuentan, pero el id del aviso sí", () => {
    expect(pageKey("https://www.empleos.test/qa/?utm_source=x&ref=1")).toBe(pageKey("https://empleos.test/qa"));
    expect(pageKey("https://ar.indeed.com/viewjob?jk=aaa&from=serp")).not.toBe(pageKey("https://ar.indeed.com/viewjob?jk=bbb"));
  });

  it("dos avisos de Indeed con distinto id no se pisan, y uno que no salió en la búsqueda no aparece", () => {
    const raw = ["aaa", "bbb", "zzz"].map((jk) => ({
      title: `QA ${jk}`, company: "C", url: `https://ar.indeed.com/viewjob?jk=${jk}`, why: "QA", postedAt: today, status: "open",
    }));
    const sources = ["aaa", "bbb"].map((jk) => ({ url: `https://ar.indeed.com/viewjob?jk=${jk}&tk=1` }));
    const { jobs } = parseFound(raw, sources, base, profiles);
    expect(jobs.map((j) => j.title).sort()).toEqual(["QA aaa", "QA bbb"]);
    expect(jobs[0].source).toBe("Indeed");
  });

  it("el mismo aviso en LinkedIn y en Bumeran se muestra una vez, con el otro enlace guardado", () => {
    const merged = mergeFound([
      { jobs: [job({ title: "QA Analyst Semi Senior", company: "Nubetech S.A.", url: "https://www.linkedin.com/jobs/view/1", source: "LinkedIn", score: 40 })], hidden: 1 },
      { jobs: [
        job({ title: "QA analyst semi-senior", company: "NUBETECH", url: "https://www.bumeran.com.ar/empleos/qa-1.html", source: "Bumeran", score: 40 }),
        job({ title: "Tester", company: "Otra", url: "https://www.bumeran.com.ar/empleos/t-2.html", source: "Bumeran", score: 80 }),
      ], hidden: 2 },
      { jobs: [job({ title: "QA Analyst Semi Senior", company: "Nubetech S.A.", url: "https://www.linkedin.com/jobs/view/1/?trk=x", score: 40 })], hidden: 0 },
    ]);
    expect(merged.jobs.map((j) => j.title)).toEqual(["Tester", "QA Analyst Semi Senior"]);
    expect(merged.jobs[1].alsoAt).toEqual([{ source: "Bumeran", url: "https://www.bumeran.com.ar/empleos/qa-1.html" }]);
    expect(merged.hidden).toBe(3);
  });

  it("sin empresa no se junta por título: dos «QA Analyst» anónimos son dos avisos", () => {
    const merged = mergeFound([{ jobs: [job({ company: "", url: "https://a.test/1" }), job({ company: "", url: "https://b.test/2" })], hidden: 0 }]);
    expect(merged.jobs).toHaveLength(2);
  });
});

describe("una búsqueda por grupo", () => {
  const calls: string[] = [];
  const fake = {
    meta: { id: "fake", label: "Falso", requiresKey: false, keyHelpUrl: "" },
    capabilities: { structuredOutput: false, webSearch: true, images: false },
    async listModels() { return []; },
    async complete(req: AIRequest) {
      const prompt = req.messages[0].content;
      calls.push(prompt);
      if (prompt.includes("SOLO en Indeed")) throw new AIProviderError("límite", "rate-limit");
      const site = prompt.includes("SOLO en LinkedIn") ? "https://www.linkedin.com/jobs/view/1" : `https://web${calls.length}.test/qa`;
      return {
        text: JSON.stringify([{ title: "QA Analyst", company: "Acme", url: site, why: "QA", postedAt: today, status: "open" }]),
        sources: [{ url: site, title: "" }],
      };
    },
  } as unknown as AIProvider;
  useOnlyProvider(fake);
  afterAll(() => useOnlyProvider(geminiProvider));

  it("si un grupo falla, los demás llegan igual y se dice cuál no respondió", async () => {
    expect(getProvider("fake")).toBe(fake);
    const settings = SettingsSchema.parse({ aiProviderId: "fake" });
    const got = await searchJobs(base, profiles, prefs, settings, { ...DEFAULT_FILTERS, keywords: "QA", deep: true });
    expect(calls).toHaveLength(4);
    expect(got.failed).toEqual(["Indeed, Glassdoor y GetOnBrd"]);
    // LinkedIn, Bumeran… y la web encontraron el mismo puesto de Acme: queda uno solo.
    expect(got.jobs).toHaveLength(1);
    expect(got.jobs[0].alsoAt).toHaveLength(2);
  });

  it("si fallan todos, el error es el de la búsqueda", async () => {
    calls.length = 0;
    const settings = SettingsSchema.parse({ aiProviderId: "fake" });
    await expect(searchJobs(base, profiles, prefs, settings, { ...DEFAULT_FILTERS, keywords: "QA", sources: ["internacionales"] }))
      .rejects.toThrow("límite");
  });
});
