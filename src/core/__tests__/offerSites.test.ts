/**
 * Which links are opened at all, and what the page reader's real answers turn
 * into. The answer shapes copy what TinyFish's fetch_content returned on
 * 2026-12-18 (`results[].text` with `final_url`, `errors[]` with `error` and
 * `status`); the posting texts are made up.
 */
import { afterAll, describe, expect, it } from "vitest";
import { CONFIRMED_SITES, confirmedSite, linkRefusal, siteNames, type JobSite } from "../offer/platforms";
import { bodyFromResult, PageFetchError, readerError, setPageFetcher, type PageFetcher } from "../offer/pageRead";
import { createMcpFetcher, type McpLike } from "../offer/mcpFetcher";
import { useOnlyProvider } from "../ai/providers";
import { geminiProvider } from "../ai/providers/gemini";
import type { AIProvider, AIRequest } from "../ai/AIProvider";
import { SettingsSchema } from "../domain/model";
import { readOfferPage } from "../tailor/pipeline";

describe("portales confirmados", () => {
  it("reconoce el dominio con o sin www y con subdominio, y nada más", () => {
    expect(confirmedSite("https://www.zonajobs.com.ar/empleos/analista-qa-123.html")?.name).toBe("ZonaJobs");
    expect(confirmedSite("https://bumeran.com.ar/empleos/x-1.html")?.name).toBe("Bumeran");
    expect(confirmedSite("https://ar.computrabajo.com/ofertas-de-trabajo/x")?.name).toBe("Computrabajo Argentina");
    // Otro país de Computrabajo no se probó: no entra.
    expect(confirmedSite("https://mx.computrabajo.com/ofertas-de-trabajo/x")).toBeNull();
    // Un dominio que solo termina igual no es el mismo sitio.
    expect(confirmedSite("https://falsozonajobs.com.ar/x")).toBeNull();
    expect(confirmedSite("ftp://zonajobs.com.ar/x")).toBeNull();
    expect(confirmedSite("no es un link")).toBeNull();
  });
  it("LinkedIn e Indeed se rechazan sin intentar, con el motivo y la salida", () => {
    const li = linkRefusal("https://www.linkedin.com/jobs/view/4495514350/");
    expect(li).toMatch(/^LinkedIn bloquea/);
    expect(li).toContain("pégalo, o sube una captura");
    expect(linkRefusal("https://ar.indeed.com/viewjob?jk=818e5ab54a713bdb")).toMatch(/^Indeed rechaza/);
  });
  it("un sitio no probado se nombra y no se intenta; uno confirmado no tiene objeción", () => {
    expect(linkRefusal("https://empleos.ejemplo.test/aviso/1")).toContain("(empleos.ejemplo.test) no está entre los portales que probé");
    expect(linkRefusal("https://getonbrd.com/jobs/qa-1")).toBe("");
    expect(linkRefusal("")).toBe("");
  });
  it("con la lista vacía no se intenta ninguno", () => {
    const none: JobSite[] = [];
    expect(confirmedSite("https://www.zonajobs.com.ar/x", none)).toBeNull();
    expect(linkRefusal("https://www.zonajobs.com.ar/x", none)).toContain("Todavía no hay portales confirmados");
  });
  it("cada portal de la lista dice cuándo y cómo se probó", () => {
    for (const s of CONFIRMED_SITES) expect(s.tested).toMatch(/^\d{4}-\d{2}-\d{2}: /);
    expect(siteNames([{ name: "A" }, { name: "B" }, { name: "C" }])).toBe("A, B y C");
  });
});

describe("respuestas reales del lector", () => {
  it("aviso leído: el texto de results[] y la dirección final", () => {
    const r = { results: [{ url: "https://zonajobs.com.ar/a", final_url: "https://www.zonajobs.com.ar/a", title: "QA", text: "# QA\n\nRequisitos…", format: "markdown" }], errors: [] };
    expect(bodyFromResult(r)).toMatchObject({ body: "# QA\n\nRequisitos…", finalUrl: "https://www.zonajobs.com.ar/a" });
  });
  it("aviso rechazado: el error de errors[] llega en palabras", () => {
    const indeed = { results: [], errors: [{ url: "https://ar.indeed.com/viewjob?jk=1", error: "target_http_error", status: 401 }] };
    expect(bodyFromResult(indeed).error).toBe("el sitio rechazó al lector de páginas (error 401)");
    const linkedin = { results: [], errors: [{ url: "https://www.linkedin.com/jobs/view/1/", error: "bot_blocked", status: 999 }] };
    expect(bodyFromResult(JSON.stringify(linkedin)).error).toBe("el sitio bloqueó al lector de páginas (error 999)");
    expect(readerError("page_not_found", 410)).toBe("el aviso ya no existe en ese sitio");
    expect(readerError("algo_raro")).toBe("algo_raro");
  });
  it("el conector devuelve ese motivo en vez de «respondió sin el contenido»", async () => {
    const mcp: McpLike = {
      async describeTool() { throw { code: "not_in_manifest" }; },
      async callTool() { return { content: [{ type: "text", text: JSON.stringify({ results: [], errors: [{ url: "u", error: "bot_blocked", status: 999 }] }) }] }; },
    };
    await expect(createMcpFetcher(mcp).fetch("https://x.test/1")).rejects.toMatchObject({
      kind: "failed", message: expect.stringContaining("TinyFish: el sitio bloqueó al lector de páginas (error 999)"),
    });
  });
});

describe("página abierta pero sin la descripción del puesto", () => {
  let answer = "";
  const fake = {
    meta: { id: "fake", label: "Falso", requiresKey: false, keyHelpUrl: "" },
    capabilities: { structuredOutput: false, webSearch: false, images: false },
    async listModels() { return []; },
    async complete(_req: AIRequest) { return { text: answer }; },
  } as unknown as AIProvider;
  useOnlyProvider(fake);
  afterAll(() => { useOnlyProvider(geminiProvider); setPageFetcher(null); });
  const settings = SettingsSchema.parse({ aiProviderId: "fake" });
  // Como el aviso de Bumeran que llegó sin descripción: título, datos y textos de la empresa.
  const page = "# QA TESTER\n\nEmpresa Ejemplo SA\n\nPresencial. Full-time. 10 vacantes.\n\n" + "Somos una empresa de servicios con atención personalizada a cada cliente. ".repeat(8);
  const serve: PageFetcher = { label: "TinyFish", async fetch() { return { body: page, format: "markdown", via: "TinyFish" }; } };

  it("si Claude dice que falta la descripción, se avisa en vez de usar lo que hay", async () => {
    setPageFetcher(serve);
    answer = JSON.stringify({ isJobPosting: true, complete: false, title: "QA TESTER", company: "Empresa Ejemplo SA", text: "Somos una empresa de servicios con atención personalizada a cada cliente. Somos una empresa de servicios." });
    await expect(readOfferPage("https://www.bumeran.com.ar/empleos/qa-1.html", settings)).rejects.toMatchObject({ kind: "empty", message: expect.stringContaining("no trajo la descripción del puesto") });
  });
  it("si solo hay un título y una línea, también", async () => {
    setPageFetcher(serve);
    answer = JSON.stringify({ isJobPosting: true, title: "QA TESTER", text: "QA TESTER. Presencial. Full-time." });
    await expect(readOfferPage("https://www.bumeran.com.ar/empleos/qa-1.html", settings)).rejects.toBeInstanceOf(PageFetchError);
  });
});
