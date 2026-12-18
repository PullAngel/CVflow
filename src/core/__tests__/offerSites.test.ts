/**
 * Which links are opened at all, and what the page reader's real answers turn
 * into. The answer shapes copy what TinyFish's fetch_content returned on
 * 2026-12-18 (`results[].text` with `final_url`, `errors[]` with `error` and
 * `status`); the posting texts are made up.
 */
import { afterAll, describe, expect, it } from "vitest";
import { CONFIRMED_SITES, confirmedSite, linkRefusal, siteNames, type JobSite } from "../offer/platforms";
import { bodyFromResult, looksGone, PageFetchError, readerError, setPageFetcher, type PageFetcher } from "../offer/pageRead";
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
    // Antes: /^LinkedIn bloquea/. El motivo cambió de redacción el 2026-12-18
    // porque en 9 avisos LinkedIn respondió de varias formas (bloqueo, límite
    // de pedidos, solo el título), no siempre con un bloqueo. Lo que importa
    // sigue igual: nombra a LinkedIn, da el motivo y la salida.
    expect(li).toMatch(/^LinkedIn .*lector de páginas/);
    expect(li).toContain("pégalo, o sube una captura");
    expect(linkRefusal("https://ar.indeed.com/viewjob?jk=818e5ab54a713bdb")).toMatch(/^Indeed rechaza/);
  });
  it("los siete portales de la prueba amplia entran, con sus subdominios", () => {
    expect(confirmedSite("https://jobs.lever.co/coderio/1845249a-e419-453b-9672-089f93a5a7a0")?.name).toBe("Lever");
    expect(confirmedSite("https://empresa.wd5.myworkdayjobs.com/es/External/job/CABA/Dev_R123456")?.name).toBe("Workday");
    expect(confirmedSite("https://dametrabajo.com/aviso/analista-soc-jr-nubax-3802abc4c90917e3")?.name).toBe("DameTrabajo");
    expect(CONFIRMED_SITES.map((s) => s.domain)).toEqual(["bumeran.com.ar", "zonajobs.com.ar", "ar.computrabajo.com", "getonbrd.com", "jobs.lever.co", "myworkdayjobs.com", "dametrabajo.com"]);
  });
  it("Glassdoor y computrabajo.com.ar se rechazan con su motivo", () => {
    expect(linkRefusal("https://www.glassdoor.com.ar/job-listing/x")).toMatch(/^Glassdoor muestra solo el menú/);
    // computrabajo.com.ar manda al listado; ar.computrabajo.com sí abre el aviso.
    expect(linkRefusal("https://www.computrabajo.com.ar/ofertas-de-trabajo/oferta-de-trabajo-de-x-3AF50125E89BEBE2")).toContain("manda al listado de búsqueda");
    expect(linkRefusal("https://ar.computrabajo.com/ofertas-de-trabajo/oferta-de-trabajo-de-x-3AF50125E89BEBE2")).toBe("");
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
  it("HTML en el campo text (como lo manda TinyFish) se reconoce como HTML", () => {
    const r = { results: [{ url: "u", final_url: "u", text: "<main><h1>QA</h1><ul><li>Postman</li></ul></main>", format: "html" }], errors: [] };
    expect(bodyFromResult(r).format).toBe("html");
    // Sin el campo format, lo delatan las etiquetas.
    expect(bodyFromResult({ text: "<section><p>QA</p></section>" }).format).toBe("html");
    expect(bodyFromResult({ text: "# QA\n\n- Postman" }).format).toBe("text");
  });
  it("límite de pedidos, aviso borrado y error como objeto también llegan en palabras", () => {
    expect(bodyFromResult({ results: [], errors: [{ url: "u", error: "target_http_error", status: 429 }] }).error).toBe("el sitio frenó al lector por demasiados pedidos (error 429)");
    expect(bodyFromResult({ results: [], errors: [{ url: "u", error: "page_not_found", status: 404 }] }).error).toBe("el aviso ya no existe en ese sitio");
    expect(bodyFromResult({ results: [], errors: [{ url: "u", error: { code: "bot_blocked", status: 999 } }] }).error).toBe("el sitio bloqueó al lector de páginas (error 999)");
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

describe("lo que llega a Claude y los avisos que ya no están", () => {
  let calls = 0;
  let prompt = "";
  const answer = JSON.stringify({ isJobPosting: true, title: "QA Analyst", company: "Ejemplo", text: "Buscamos QA Analyst con experiencia en Postman y pruebas de regresión para un equipo de producto en Buenos Aires." });
  const fake = {
    meta: { id: "fake2", label: "Falso", requiresKey: false, keyHelpUrl: "" },
    capabilities: { structuredOutput: false, webSearch: false, images: false },
    async listModels() { return []; },
    async complete(req: AIRequest) { calls++; prompt = String(req.messages[0].content); return { text: answer }; },
  } as unknown as AIProvider;
  const settings = SettingsSchema.parse({ aiProviderId: "fake2" });
  afterAll(() => { useOnlyProvider(geminiProvider); setPageFetcher(null); });
  const viaMcp = (result: unknown) => createMcpFetcher({
    async describeTool() { throw { code: "not_in_manifest" }; },
    async callTool() { return { content: [{ type: "text", text: JSON.stringify(result) }] }; },
  });

  it("el HTML de TinyFish llega a Claude sin etiquetas", async () => {
    useOnlyProvider(fake);
    const html = "<main><h1>QA Analyst</h1><p>Buscamos QA Analyst con experiencia en Postman y pruebas de regresión para un equipo de producto en Buenos Aires.</p><ul><li>Postman</li><li>Pruebas de regresión</li></ul>" + "<p>Otros avisos parecidos en la zona norte y en la ciudad.</p>".repeat(4) + "</main>";
    setPageFetcher(viaMcp({ results: [{ url: "https://www.bumeran.com.ar/empleos/qa-analyst-ejemplo-1118000001.html", final_url: "https://www.bumeran.com.ar/empleos/qa-analyst-ejemplo-1118000001.html", text: html, format: "html" }], errors: [] }));
    const r = await readOfferPage("https://www.bumeran.com.ar/empleos/qa-analyst-ejemplo-1118000001.html", settings);
    expect(r.method).toBe("claude");
    const page = prompt.slice(prompt.indexOf("<pagina>"), prompt.indexOf("</pagina>"));
    expect(page).toContain("- Postman");
    expect(page).not.toMatch(/<(main|h1|p|ul|li)>/);
  });

  it("un aviso borrado que manda a /404 con otros avisos no llega a Claude", async () => {
    useOnlyProvider(fake);
    calls = 0;
    const otros = "<html><body><p>Cambió de identidad, se movió de lugar o dejó de existir.</p><p>Últimos empleos publicados</p>" + "<p>Importante empresa busca Analista de Flota con Excel intermedio y orientación al cliente.</p>".repeat(5) + "</body></html>";
    setPageFetcher(viaMcp({ results: [{ url: "x", final_url: "https://www.bumeran.com.ar/404", text: otros, format: "html" }], errors: [] }));
    await expect(readOfferPage("https://www.bumeran.com.ar/empleos/qa-analyst-empresa-1100000001.html", settings)).rejects.toMatchObject({ kind: "gone", message: expect.stringContaining("Este aviso ya no está") });
    expect(calls).toBe(0);
  });

  it("detecta el listado, la página de error y el aviso que dice que no existe; no confunde un aviso que sigue ahí", () => {
    const body = "<main><p>Analista QA. Requisitos: Postman.</p></main>";
    // computrabajo.com.ar manda al listado: el id del aviso ya no está en la dirección (solo en el #).
    expect(looksGone("https://www.computrabajo.com.ar/ofertas-de-trabajo/oferta-de-trabajo-de-analista-qa-3AF50125E89BEBE261373E686DCF3405",
      { body, finalUrl: "https://ar.computrabajo.com/trabajo-de-analista-qa#3AF50125E89BEBE261373E686DCF3405&domv" })).toBe(true);
    expect(looksGone("https://www.bumeran.com.ar/empleos/qa-1118000001.html", { body, finalUrl: "https://www.bumeran.com.ar/404" })).toBe(true);
    expect(looksGone("https://getonbrd.com/jobs/qa/qa-ejemplo", { body: "<p>Page not found</p><p>Buscá otros empleos</p>", finalUrl: "https://getonbrd.com/jobs/qa/qa-ejemplo" })).toBe(true);
    // Misma dirección, otra con www o con el idioma agregado: el id sigue, es el aviso.
    expect(looksGone("https://www.bumeran.com.ar/empleos/qa-1118000001.html", { body, finalUrl: "https://www.bumeran.com.ar/empleos/qa-1118000001.html" })).toBe(false);
    expect(looksGone("https://empresa.wd5.myworkdayjobs.com/External/job/CABA/Dev_R123456", { body, finalUrl: "https://empresa.wd5.myworkdayjobs.com/es/External/job/CABA/Dev_R123456" })).toBe(false);
    expect(looksGone("https://getonbrd.com/jobs/qa/qa-ejemplo", { body })).toBe(false);
    // Un aviso cerrado que sigue mostrando su texto no es «ya no está»: eso lo marca status.
    expect(looksGone("https://www.bumeran.com.ar/empleos/qa-1118000001.html", { body: "<p>La empresa finalizó este aviso</p><p>QA Automation. Requisitos: Cypress.</p>", finalUrl: "https://www.bumeran.com.ar/empleos/qa-1118000001.html" })).toBe(false);
  });
});
