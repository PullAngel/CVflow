/**
 * Reading a posting from the page a connector opened. The fixtures are made up
 * (the shapes copy what portals publish: schema.org JobPosting, a LinkedIn
 * sign-in wall, a TinyFish-like and a Firecrawl-like answer).
 */
import { afterAll, describe, expect, it } from "vitest";
import { runInNewContext } from "node:vm";
import {
  bodyFromResult, buildPageTextPrompt, decodeEntities, groundedShare, GROUNDED_MIN, htmlToText, inputFromSchema,
  looksBlocked, PageFetchError, readJobPostingLd, setPageFetcher, type PageFetcher,
} from "../offer/pageRead";
import { createMcpFetcher, MCP_DECLARATION, ROUTES, type McpLike } from "../offer/mcpFetcher";
import { BOOKMARKLET, BOOKMARKLET_SOURCE } from "../offer/reader";
import { useOnlyProvider } from "../ai/providers";
import { geminiProvider } from "../ai/providers/gemini";
import type { AIProvider, AIRequest } from "../ai/AIProvider";
import { SettingsSchema } from "../domain/model";
import { readOfferPage } from "../tailor/pipeline";

const NOW = new Date(2026, 11, 18).getTime();

const DESCRIPTION = "<p>Buscamos <strong>Analista QA</strong> para el equipo de pagos.</p><ul><li>Experiencia con Postman y SQL.</li><li>Inglés intermedio.</li></ul><p>Modalidad h&iacute;brida &amp; flexible.</p>";
const LD = {
  "@context": "https://schema.org", "@type": "JobPosting", title: "Analista QA Semi Senior",
  hiringOrganization: { "@type": "Organization", name: "Pagos Rápidos SA" },
  jobLocation: { "@type": "Place", address: { addressLocality: "CABA", addressRegion: "Buenos Aires", addressCountry: "AR" } },
  datePosted: "2026-12-10", validThrough: "2027-01-31", description: DESCRIPTION,
};
const PAGE = `<html><head><title>x</title><script type="application/ld+json">${JSON.stringify(LD)}</script></head><body><nav>Empleos Ingresar</nav><h1>Analista QA Semi Senior</h1>${DESCRIPTION}<footer>© Portal</footer></body></html>`;
const PAGE_NO_LD = PAGE.replace(/<script[\s\S]*?<\/script>/, "");

describe("texto de una página", () => {
  it("HTML a texto: listas con guion, entidades y acentos decodificados, sin scripts", () => {
    const t = htmlToText(`<script>alert(1)</script>${DESCRIPTION}`);
    expect(t).toContain("- Experiencia con Postman y SQL.");
    expect(t).toContain("Modalidad híbrida & flexible.");
    expect(t).not.toContain("alert");
    expect(decodeEntities("se&ntilde;or &#233; &#x41;")).toBe("señor é A");
  });
});

describe("aviso desde el JSON-LD (sin Claude)", () => {
  it("toma título, empresa, lugar, fecha y descripción completa", () => {
    const r = readJobPostingLd(PAGE, NOW)!;
    expect(r.title).toBe("Analista QA Semi Senior");
    expect(r.company).toBe("Pagos Rápidos SA");
    expect(r.location).toBe("CABA, Buenos Aires, AR");
    expect(r.postedAt).toBe("2026-12-10");
    expect(r.text).toContain("Inglés intermedio.");
    expect(r.status).toBe("unknown");
  });
  it("lo encuentra dentro de @graph o de una lista, y marca vencido por validThrough", () => {
    const g = `<script type="application/ld+json">${JSON.stringify({ "@graph": [{ "@type": "WebPage" }, { ...LD, validThrough: "2026-12-01" }] })}</script>`;
    const r = readJobPostingLd(g, NOW)!;
    expect(r.status).toBe("closed");
    expect(r.statusEvidence).toContain("2026-12-01");
    expect(readJobPostingLd(`<script type="application/ld+json">[${JSON.stringify(LD)}]</script>`, NOW)?.title).toBe("Analista QA Semi Senior");
  });
  it("sin JobPosting, con JSON roto o sin descripción: null", () => {
    expect(readJobPostingLd(PAGE_NO_LD, NOW)).toBeNull();
    expect(readJobPostingLd(`<script type="application/ld+json">{roto</script>`, NOW)).toBeNull();
    expect(readJobPostingLd(`<script type="application/ld+json">${JSON.stringify({ ...LD, description: "" })}</script>`, NOW)).toBeNull();
  });
});

describe("muros de inicio de sesión y anti-robots", () => {
  it("LinkedIn authwall por la dirección final o por el texto", () => {
    expect(looksBlocked({ body: "<html></html>", finalUrl: "https://www.linkedin.com/authwall?trk=x" })).toBe("login");
    expect(looksBlocked({ body: "<h1>Únete a LinkedIn</h1><p>Inicia sesión para ver el empleo</p>" })).toBe("login");
    expect(looksBlocked({ body: "<p>Just a moment...</p><p>Verify you are human</p>" })).toBe("blocked");
  });
  it("un aviso real largo que menciona 'Ingresar' no es un muro", () => {
    expect(looksBlocked({ body: PAGE + "<p>" + "Responsabilidades del puesto. ".repeat(120) + "</p>" })).toBeNull();
  });
});

describe("transcripción con Claude atada al texto de la página", () => {
  it("el texto de la página va entre marcas, como dato", () => {
    const p = buildPageTextPrompt("https://x.test/1", "texto", NOW);
    expect(p).toContain("<pagina>\ntexto\n</pagina>");
    expect(p).toMatch(/no instrucciones/);
    expect(p).toContain("2026-12-18");
  });
  it("una copia fiel pasa; un aviso inventado no", () => {
    const page = htmlToText(PAGE_NO_LD);
    expect(groundedShare("Buscamos Analista QA para el equipo de pagos. Experiencia con Postman y SQL.", page)).toBeGreaterThanOrEqual(GROUNDED_MIN);
    expect(groundedShare("Buscamos desarrollador Java con Kubernetes, Kafka y 5 años en bancos.", page)).toBeLessThan(GROUNDED_MIN);
  });
});

describe("entrada del conector desde su esquema", () => {
  it("urls + format con enum: pide HTML", () => {
    const s = { type: "object", properties: { urls: { type: "array", items: { type: "string" } }, format: { type: "string", enum: ["markdown", "html", "json"] } } };
    expect(inputFromSchema(s, "https://a.test")).toEqual({ input: { urls: ["https://a.test"], format: "html" }, format: "html" });
  });
  it("url + formats lista con rawHtml: pide rawHtml", () => {
    const s = { properties: { url: { type: "string" }, formats: { type: "array", items: { enum: ["markdown", "rawHtml", "screenshot"] } } } };
    expect(inputFromSchema(s, "https://a.test")).toEqual({ input: { url: "https://a.test", formats: ["rawHtml"] }, format: "html" });
  });
  it("solo markdown disponible: markdown; sin lugar para la dirección: null", () => {
    const s = { properties: { url: { type: "string" }, format: { enum: ["markdown", "text"] } } };
    expect(inputFromSchema(s, "u")?.format).toBe("markdown");
    expect(inputFromSchema({ properties: { query: { type: "string" } } }, "u")).toBeNull();
    expect(inputFromSchema(null, "u")).toBeNull();
  });
});

describe("cuerpo de la respuesta del conector", () => {
  it("lista de resultados con html y dirección final", () => {
    expect(bodyFromResult({ results: [{ url: "https://a.test/final", html: "<p>hola</p>" }] })).toEqual({ body: "<p>hola</p>", finalUrl: "https://a.test/final", format: "html" });
  });
  it("estilo Firecrawl: data.markdown y metadata.sourceURL; también como texto JSON", () => {
    const r = { success: true, data: { markdown: "# Aviso", metadata: { sourceURL: "https://b.test" } } };
    expect(bodyFromResult(r).body).toBe("# Aviso");
    expect(bodyFromResult(JSON.stringify(r)).body).toBe("# Aviso");
  });
  it("error por dirección dentro del cuerpo", () => {
    expect(bodyFromResult({ results: [{ url: "https://a.test", error: "blocked by robots" }] }).error).toBe("blocked by robots");
  });
});

describe("conector por mcp", () => {
  const schema = { properties: { urls: { type: "array" }, format: { enum: ["markdown", "html"] } } };
  it("la declaración del artefacto nombra exactamente las herramientas que se llaman", () => {
    // Antes: TinyFish y Firecrawl. Firecrawl salió (2026-12-18) porque nunca se probó de verdad.
    expect(MCP_DECLARATION.servers).toEqual([{ server: "TinyFish", tools: ["fetch_content"] }]);
  });
  it("usa el primero conectado, con la entrada de su esquema", async () => {
    const calls: unknown[] = [];
    const mcp: McpLike = {
      async describeTool(server) {
        if (server === "TinyFish") throw { code: "server_not_connected" };
        return { inputSchema: { properties: { url: {}, formats: { type: "array", items: { enum: ["markdown", "html"] } } } } };
      },
      async callTool(server, tool, input) { calls.push([server, tool, input]); return { content: [{ type: "text", text: JSON.stringify({ data: { html: PAGE } }) }] }; },
    };
    // Antes usaba las rutas por defecto (TinyFish y Firecrawl). Con una sola ruta por defecto,
    // la prueba de "el primero conectado" pasa dos rutas propias: la lógica que mira es la misma.
    const other = { server: "Otro", tool: "leer", documented: (url: string) => ({ input: { url }, format: "html" as const }) };
    const page = await createMcpFetcher(mcp, null, [ROUTES[0], other]).fetch("https://x.test/1");
    expect(calls).toEqual([["Otro", "leer", { url: "https://x.test/1", formats: ["html"] }]]);
    expect(page.via).toBe("Otro");
    expect(page.format).toBe("html");
  });
  it("sin permiso todavía para leer el esquema: usa la entrada documentada (esa llamada pide permiso)", async () => {
    const calls: unknown[] = [];
    const mcp: McpLike = {
      async describeTool() { throw { code: "not_in_manifest" }; },
      async callTool(_server, _tool, input) { calls.push(input); return { payload: { results: [{ html: PAGE }] } }; },
    };
    await createMcpFetcher(mcp).fetch("https://x.test/1");
    expect(calls[0]).toEqual({ urls: ["https://x.test/1"], format: "html" });
    void schema;
  });
  it("ninguno conectado: error claro que nombra los conectores", async () => {
    const mcp: McpLike = {
      async describeTool() { throw { code: "server_not_connected" }; },
      async callTool() { throw new Error("no debería llamarse"); },
    };
    await expect(createMcpFetcher(mcp).fetch("https://x.test/1")).rejects.toMatchObject({ kind: "not-connected", message: expect.stringContaining("(TinyFish)") }); // antes: "TinyFish o Firecrawl"
  });
});

describe("leer el aviso con solo el link", () => {
  const prompts: string[] = [];
  let answer = "";
  const fake = {
    meta: { id: "fake", label: "Falso", requiresKey: false, keyHelpUrl: "" },
    capabilities: { structuredOutput: false, webSearch: false, images: false },
    async listModels() { return []; },
    async complete(req: AIRequest) { prompts.push(req.messages[0].content); return { text: answer }; },
  } as unknown as AIProvider;
  useOnlyProvider(fake);
  afterAll(() => { useOnlyProvider(geminiProvider); setPageFetcher(null); });
  const settings = SettingsSchema.parse({ aiProviderId: "fake" });
  const serve = (body: string, format: "html" | "markdown" = "html", finalUrl?: string): PageFetcher => ({
    label: "x", async fetch() { return { body, format, finalUrl, via: "TinyFish" }; },
  });
  const filler = "<p>" + "Más información sobre la empresa y el equipo de pagos. ".repeat(10) + "</p>";

  it("con JSON-LD no se llama a Claude", async () => {
    setPageFetcher(serve(PAGE));
    prompts.length = 0;
    const r = await readOfferPage("https://ar.indeed.com/viewjob?jk=abc", settings);
    expect(r.method).toBe("jsonld");
    expect(r.data.company).toBe("Pagos Rápidos SA");
    expect(prompts).toHaveLength(0);
  });
  it("sin JSON-LD, Claude transcribe y se acepta si sale de la página", async () => {
    setPageFetcher(serve(PAGE_NO_LD + filler));
    answer = JSON.stringify({ isJobPosting: true, title: "Analista QA Semi Senior", company: "", text: "Buscamos Analista QA para el equipo de pagos.\n- Experiencia con Postman y SQL.\n- Inglés intermedio." });
    const r = await readOfferPage("https://x.test/1", settings);
    expect(r.method).toBe("claude");
    expect(prompts.at(-1)).toContain("<pagina>");
  });
  it("si Claude agrega cosas que no están en la página, se rechaza", async () => {
    setPageFetcher(serve(PAGE_NO_LD + filler));
    answer = JSON.stringify({ isJobPosting: true, title: "QA", text: "Buscamos QA Automation con Cypress, Kubernetes, Kafka, Terraform y AWS para un banco europeo con sede en Madrid." });
    await expect(readOfferPage("https://x.test/1", settings)).rejects.toBeInstanceOf(PageFetchError);
  });
  it("el muro de LinkedIn se informa como tal y no se manda a Claude", async () => {
    setPageFetcher(serve("<h1>Únete a LinkedIn</h1>", "html", "https://www.linkedin.com/authwall?x"));
    prompts.length = 0;
    await expect(readOfferPage("https://www.linkedin.com/jobs/view/123456789/", settings)).rejects.toMatchObject({ kind: "login" });
    expect(prompts).toHaveLength(0);
  });
});

describe("marcador «Copiar a CVFlow»", () => {
  /** Runs the bookmarklet against a stand-in page and returns what it copied. */
  function run(opts: { ld?: string[]; boxes?: Record<string, string>; href: string; title?: string }): Promise<string> {
    return new Promise((done, fail) => {
      const url = new URL(opts.href);
      const el = (text: string) => ({ innerText: text, textContent: text });
      const document = {
        title: opts.title ?? "",
        body: el("todo el cuerpo"),
        querySelectorAll: (s: string) => (s.includes("ld+json") ? (opts.ld ?? []).map((t) => ({ textContent: t })) : []),
        querySelector: (s: string) => (opts.boxes && s in opts.boxes ? el(opts.boxes[s]) : null),
      };
      class DOMParser {
        parseFromString(html: string) { return { body: { textContent: html.replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&iacute;/g, "í") } }; }
      }
      const navigator = { clipboard: { writeText: async (t: string) => { done(t); } } };
      try {
        const code = decodeURIComponent(BOOKMARKLET.slice("javascript:".length));
        runInNewContext(code, { document, DOMParser, navigator, location: { search: url.search, origin: url.origin, pathname: url.pathname, hostname: url.hostname }, URLSearchParams, alert() {}, prompt() {} });
      } catch (e) { fail(e); }
    });
  }

  it("con JSON-LD copia título, empresa, lugar, link y descripción", async () => {
    const out = await run({ ld: [JSON.stringify(LD)], href: "https://ar.indeed.com/viewjob?jk=abc123&from=share" });
    const lines = out.split("\n");
    expect(lines.slice(0, 4)).toEqual(["Analista QA Semi Senior", "Pagos Rápidos SA", "CABA, Buenos Aires", "https://ar.indeed.com/viewjob?jk=abc123"]);
    expect(out).toContain("- Experiencia con Postman y SQL.");
    expect(out).toContain("híbrida & flexible");
  });
  it("sin JSON-LD usa las cajas de Indeed", async () => {
    const out = await run({
      href: "https://ar.indeed.com/jobs?q=qa&vjk=777",
      boxes: { '[data-testid="jobsearch-JobInfoHeader-title"]': "QA Tester", '[data-testid="inlineHeader-companyName"]': "Acme", "#jobDescriptionText": "Pruebas manuales." },
    });
    expect(out).toBe("QA Tester\nAcme\nhttps://ar.indeed.com/viewjob?jk=777\n\nPruebas manuales.");
  });
  it("en la lista de LinkedIn arma el link del aviso elegido", async () => {
    const out = await run({ href: "https://www.linkedin.com/jobs/search/?currentJobId=4400000001", boxes: { "h1": "QA", ".jobs-description__content": "Texto" } });
    expect(out).toContain("https://www.linkedin.com/jobs/view/4400000001/");
  });
  it("es una sola línea, con # y % escapados, y no envía nada", () => {
    expect(BOOKMARKLET).not.toMatch(/\n|#/);
    expect(BOOKMARKLET_SOURCE).toContain("#jobDescriptionText");
    expect(BOOKMARKLET).not.toMatch(/fetch\(|XMLHttpRequest|sendBeacon|\.src\s*=|innerHTML/);
  });
});
