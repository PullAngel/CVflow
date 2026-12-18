/** Buscar: dos búsquedas por defecto, una por grupo solo con la búsqueda profunda; sin juntar avisos distintos. */
import { afterAll, describe, expect, it } from "vitest";
import { PreferencesSchema, SettingsSchema } from "../domain/model";
import { buildDemoBase, buildDemoProfiles } from "../demo/demoData";
import { mergeFound, type FoundJob } from "../search/reverseSearch";
import { DEFAULT_FILTERS, readFilters } from "../search/filters";
import { NORMAL_SEARCHES, SEARCH_SOURCES, searchBatches } from "../search/sources";
import { useOnlyProvider } from "../ai/providers";
import { geminiProvider } from "../ai/providers/gemini";
import type { AIProvider, AIRequest } from "../ai/AIProvider";
import { searchJobs } from "../tailor/pipeline";

const base = buildDemoBase();
const profiles = buildDemoProfiles();
const prefs = PreferencesSchema.parse({});
const today = new Date().toISOString().slice(0, 10);

const job = (over: Partial<FoundJob>): FoundJob => ({
  title: "Vendedor", company: "Tiendas Sur", url: "https://www.bumeran.com.ar/empleos/vendedor-1.html", summary: "", postedAt: today,
  status: "open", bestProfileId: "", bestProfileName: "", score: 50, ...over,
});

describe("cuántas búsquedas", () => {
  it("sin búsqueda profunda, los 4 grupos van en 2 búsquedas que siguen cubriendo todos los sitios", () => {
    const batches = searchBatches([], false);
    expect(batches).toHaveLength(NORMAL_SEARCHES);
    expect(NORMAL_SEARCHES).toBe(2);
    expect(batches.flatMap((b) => b.ids).sort()).toEqual(SEARCH_SOURCES.map((s) => s.id).sort());
    const text = batches.map((b) => b.where).join(" ").toLowerCase();
    for (const site of ["linkedin.com/jobs", "bumeran", "zonajobs", "computrabajo", "indeed", "glassdoor", "getonbrd", "google o duckduckgo"]) {
      expect(text).toContain(site);
    }
    // Un grupo no le dice a la misma búsqueda que mire «solo» en él.
    expect(text).not.toContain("solo en");
  });

  it("con búsqueda profunda, una búsqueda por grupo marcado", () => {
    expect(searchBatches([], true)).toHaveLength(4);
    expect(searchBatches(["linkedin", "web"], true).map((b) => b.ids)).toEqual([["linkedin"], ["web"]]);
  });

  it("marcar 3 grupos sin búsqueda profunda sigue siendo 2 búsquedas; marcar 1 es 1", () => {
    expect(searchBatches(["linkedin", "portales", "web"], false)).toHaveLength(2);
    expect(searchBatches(["portales"], false).map((b) => b.ids)).toEqual([["portales"]]);
  });

  it("la búsqueda profunda arranca apagada y se recuerda solo si se marcó", () => {
    expect(DEFAULT_FILTERS.deep).toBe(false);
    expect(readFilters({ keywords: "QA" }).deep).toBe(false);
    expect(readFilters({ deep: "sí" }).deep).toBe(false);
    expect(readFilters({ deep: true }).deep).toBe(true);
  });
});

describe("búsqueda de punta a punta", () => {
  const calls: string[] = [];
  const fake = {
    meta: { id: "fake-depth", label: "Falso", requiresKey: false, keyHelpUrl: "" },
    capabilities: { structuredOutput: false, webSearch: true, images: false },
    async listModels() { return []; },
    async complete(req: AIRequest) {
      calls.push(req.messages[0].content);
      return { text: "[]", sources: [] };
    },
  } as unknown as AIProvider;
  useOnlyProvider(fake);
  afterAll(() => useOnlyProvider(geminiProvider));
  const settings = SettingsSchema.parse({ aiProviderId: "fake-depth" });

  it("por defecto hace 2 llamadas a la IA; con la casilla, 4", async () => {
    calls.length = 0;
    await searchJobs(base, profiles, prefs, settings, { ...DEFAULT_FILTERS, keywords: "QA" });
    expect(calls).toHaveLength(2);
    calls.length = 0;
    await searchJobs(base, profiles, prefs, settings, { ...DEFAULT_FILTERS, keywords: "QA", deep: true });
    expect(calls).toHaveLength(4);
  });
});

describe("avisos con el mismo título en la misma empresa", () => {
  it("dos avisos distintos en el mismo portal son dos avisos", () => {
    const merged = mergeFound([{ jobs: [
      job({ url: "https://www.bumeran.com.ar/empleos/vendedor-1.html" }),
      job({ url: "https://www.bumeran.com.ar/empleos/vendedor-2.html" }),
    ], hidden: 0 }]);
    expect(merged.jobs.map((j) => j.url)).toEqual([
      "https://www.bumeran.com.ar/empleos/vendedor-1.html",
      "https://www.bumeran.com.ar/empleos/vendedor-2.html",
    ]);
    expect(merged.jobs.every((j) => !j.alsoAt?.length)).toBe(true);
  });

  it("aunque lleguen en búsquedas distintas", () => {
    const merged = mergeFound([
      { jobs: [job({ url: "https://ar.computrabajo.com/ofertas-de-trabajo/oferta-de-trabajo-de-vendedor-AAA111" })], hidden: 0 },
      { jobs: [job({ url: "https://ar.computrabajo.com/ofertas-de-trabajo/oferta-de-trabajo-de-vendedor-BBB222" })], hidden: 0 },
    ]);
    expect(merged.jobs).toHaveLength(2);
  });

  it("el mismo aviso en otro portal sigue juntándose con el primero", () => {
    const merged = mergeFound([{ jobs: [
      job({ url: "https://www.bumeran.com.ar/empleos/vendedor-1.html" }),
      job({ url: "https://www.bumeran.com.ar/empleos/vendedor-2.html" }),
      job({ url: "https://www.zonajobs.com.ar/empleos/vendedor-9.html" }),
    ], hidden: 0 }]);
    expect(merged.jobs).toHaveLength(2);
    expect(merged.jobs[0].alsoAt).toEqual([{ source: "ZonaJobs", url: "https://www.zonajobs.com.ar/empleos/vendedor-9.html" }]);
  });
});
