/**
 * The page fetcher of the artifact build: a connector of the viewer's in
 * claude.ai (capability `mcp`) opens the address and gives back the page.
 *
 * Which connectors, and why:
 * - TinyFish `fetch_content`: free (no card), opens the page in a real
 *   browser, so pages built with JavaScript come back whole.
 * - Firecrawl `firecrawl_scrape`: the usual alternative; free credits are few.
 * The first one the person has connected and allowed is used.
 *
 * The tool's arguments come from its own schema (`describeTool`). When the
 * schema cannot be read yet (the connector was not allowed for this page),
 * the input documented by each service is used once; that first call is
 * also what asks the person for permission.
 */
import { bodyFromResult, inputFromSchema, PageFetchError, type FetchedPage, type PageFetcher } from "./pageRead";

/** The part of `claude.use("mcp")` used here. */
export interface McpLike {
  describeTool(server: string, tool: string): Promise<{ inputSchema: unknown }>;
  callTool(server: string, tool: string, input?: unknown, options?: { signal?: AbortSignal; cache?: unknown }): Promise<{ content?: unknown[]; payload?: unknown; structuredContent?: unknown }>;
}
export interface PermissionsLike { request(names: string[]): Promise<unknown> }

export interface ConnectorRoute {
  server: string;
  tool: string;
  /** Input as the service documents it, used only when the schema is unreadable. */
  documented: (url: string) => { input: Record<string, unknown>; format: FetchedPage["format"] };
}

export const ROUTES: ConnectorRoute[] = [
  // docs.tinyfish.ai/fetch-api/reference: `urls` (max 10) and `format`.
  { server: "TinyFish", tool: "fetch_content", documented: (url) => ({ input: { urls: [url], format: "html" }, format: "html" }) },
  // github.com/firecrawl/firecrawl-mcp-server: `url` and `formats`.
  { server: "Firecrawl", tool: "firecrawl_scrape", documented: (url) => ({ input: { url, formats: ["html"] }, format: "html" }) },
];

/** What the manifest declares, so the declaration and the code cannot drift apart. */
export const MCP_DECLARATION = { servers: ROUTES.map((r) => ({ server: r.server, tools: [r.tool] })) };

const code = (e: unknown) => (e && typeof e === "object" ? String((e as { code?: unknown }).code ?? "") : "");
const message = (e: unknown) => (e && typeof e === "object" ? String((e as { message?: unknown }).message ?? "") : String(e ?? ""));

/** Codes meaning "this connector is not here for this person", so the next one is tried. */
const ABSENT = new Set(["server_not_connected", "server_not_found", "not_in_manifest", "needs_reauth", "self_only", "not_granted", "capability_disabled", "capability_removed", "held_export"]);

/** All text of a result: payload first, then every text block. */
function resultParts(r: { content?: unknown[]; payload?: unknown; structuredContent?: unknown }): unknown[] {
  const blocks = (r.content ?? []).map((b) => (b && typeof b === "object" && (b as { type?: string }).type === "text" ? (b as { text?: string }).text : null)).filter(Boolean);
  return [r.structuredContent, r.payload, ...blocks];
}

export function createMcpFetcher(mcp: McpLike, permissions?: PermissionsLike | null, routes: ConnectorRoute[] = ROUTES): PageFetcher {
  return {
    label: routes.map((r) => r.server).join(" o "),
    async fetch(url, signal) {
      const problems: string[] = [];
      for (const route of routes) {
        if (signal?.aborted) throw new PageFetchError("Cancelado.", "failed");
        try { await permissions?.request([`mcp:${route.server}`]); } catch { /* the call below asks again */ }
        let plan = route.documented(url);
        try {
          const d = await mcp.describeTool(route.server, route.tool);
          plan = inputFromSchema(d.inputSchema, url) ?? plan;
        } catch (e) {
          if (code(e) === "server_not_connected" || code(e) === "server_not_found" || code(e) === "needs_reauth") {
            problems.push(`${route.server}: ${code(e) === "needs_reauth" ? "hay que volver a conectarlo" : "no está conectado"}`);
            continue;
          }
          // not_in_manifest before the first Allow, or no schema: the documented input is used.
        }
        let result;
        try {
          result = await mcp.callTool(route.server, route.tool, plan.input, { signal, cache: false });
        } catch (e) {
          const c = code(e);
          if (c === "cancelled") throw new PageFetchError("Cancelado.", "failed");
          if (ABSENT.has(c)) { problems.push(`${route.server}: ${c === "not_in_manifest" ? "no le diste permiso a esta página" : "no disponible"}`); continue; }
          problems.push(`${route.server}: ${message(e) || c}`);
          continue;
        }
        for (const part of resultParts(result)) {
          const got = bodyFromResult(part);
          if (got.body) return { body: got.body, format: got.format ?? plan.format, finalUrl: got.finalUrl, via: route.server };
          if (got.error) { problems.push(`${route.server}: ${got.error}`); break; }
        }
        if (!problems.some((p) => p.startsWith(route.server))) problems.push(`${route.server}: respondió sin el contenido de la página`);
      }
      const none = problems.every((p) => /no está conectado|no disponible|permiso|volver a conectar/.test(p));
      throw new PageFetchError(
        none
          ? `Para abrir links necesito un conector que lea páginas (${routes.map((r) => r.server).join(" o ")}) conectado en tu cuenta de Claude. ${problems.join(". ")}.`
          : `El conector no pudo abrir la página. ${problems.join(". ")}.`,
        none ? "not-connected" : "failed",
      );
    },
  };
}
