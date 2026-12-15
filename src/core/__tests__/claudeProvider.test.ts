/** Claude as the engine: Haiku by default, Sonnet only at declared moments. */
import { describe, expect, it } from "vitest";
import { AIProviderError } from "../ai/AIProvider";
import { CLAUDE_MODELS, MOMENTS } from "../ai/providers/claudeModels";
import { createClaudeProvider, detectRuntime, resetUsage, usage } from "../ai/providers/claude";

const messages = [
  { role: "system" as const, content: "REGLAS: no inventes." },
  { role: "user" as const, content: "DATOS: oferta de QA." },
];

/** A fake `claude.use("sample")` that records what it was asked. */
function fakeSample(answer: object = { text: "ok", truncated: false }, limits = { webSearch: true }) {
  const calls: { input: unknown; opts: Record<string, unknown> }[] = [];
  const sample: any = async (input: unknown, opts: Record<string, unknown>) => { calls.push({ input, opts }); return answer; };
  sample.limits = async () => limits;
  return { calls, global: { use: async (name: string) => (name === "sample" ? sample : null) } };
}

const provider = (g: unknown) => createClaudeProvider(() => detectRuntime(g));

describe("qué modelo usa cada momento", () => {
  it("lo liviano por defecto; Sonnet solo en la búsqueda inversa", async () => {
    const fast = fakeSample();
    await provider(fast.global).complete({ messages, effort: "fast" }, { apiKey: "", model: "" });
    expect(fast.calls[0].opts).toMatchObject({ model: CLAUDE_MODELS.fast.id, modelTier: "quick" });

    const deep = fakeSample();
    await provider(deep.global).complete({ messages, effort: "deep" }, { apiKey: "", model: "" });
    expect(deep.calls[0].opts).toMatchObject({ model: CLAUDE_MODELS.deep.id, modelTier: "complex" });

    expect(MOMENTS.reverseSearch.effort).toBe("deep");
    expect(Object.entries(MOMENTS).filter(([, m]) => m.effort === "deep").map(([k]) => k)).toEqual(["reverseSearch"]);
  });

  it("sin pedir nada, usa el modelo liviano", async () => {
    const f = fakeSample();
    await provider(f.global).complete({ messages }, { apiKey: "", model: "" });
    expect(f.calls[0].opts.model).toBe(CLAUDE_MODELS.fast.id);
  });
});

describe("lo que se le envía a Claude", () => {
  it("junta reglas y datos en una sola entrada, reglas primero", async () => {
    const f = fakeSample();
    await provider(f.global).complete({ messages }, { apiKey: "", model: "" });
    const sent = String(f.calls[0].input);
    expect(sent.indexOf("REGLAS")).toBeGreaterThanOrEqual(0);
    expect(sent.indexOf("REGLAS")).toBeLessThan(sent.indexOf("DATOS"));
  });

  it("la búsqueda web se pide solo si se la pide y existe", async () => {
    const yes = fakeSample({ text: "x", sources: [{ url: "https://a.test/1", title: "A" }] });
    const res = await provider(yes.global).complete({ messages, web: true }, { apiKey: "", model: "" });
    expect(yes.calls[0].opts.webSearch).toBe(true);
    expect(res.sources).toEqual([{ url: "https://a.test/1", title: "A" }]);

    const no = fakeSample();
    await provider(no.global).complete({ messages }, { apiKey: "", model: "" });
    expect(no.calls[0].opts.webSearch).toBeUndefined();

    const absent = fakeSample({ text: "x" }, { webSearch: false });
    await expect(provider(absent.global).complete({ messages, web: true }, { apiKey: "", model: "" }))
      .rejects.toMatchObject({ code: "config" });
  });
});

describe("cuando Claude no está o falla", () => {
  it("fuera de Claude, lo dice sin romper", async () => {
    const e = await provider(undefined).complete({ messages }, { apiKey: "", model: "" }).catch((x) => x);
    expect(e).toBeInstanceOf(AIProviderError);
    expect(e.code).toBe("config");
    expect(e.message).toMatch(/Claude/);
  });

  it.each([
    [{ code: "not_granted", message: "x" }, "config"],
    [{ code: "rate_limited", message: "x" }, "rate-limit"],
    [{ code: "otra_cosa", message: "x" }, "server"],
  ])("traduce %j a %s", async (rejection, code) => {
    const g = { use: async () => Object.assign(async () => { throw rejection; }, { limits: async () => ({}) }) };
    await expect(provider(g).complete({ messages }, { apiKey: "", model: "" })).rejects.toMatchObject({ code });
  });

  it("una respuesta sin texto es un error, no un silencio", async () => {
    const f = fakeSample({ text: "" });
    await expect(provider(f.global).complete({ messages }, { apiKey: "", model: "" })).rejects.toMatchObject({ code: "empty" });
  });
});

describe("el otro entorno: window.claude.complete()", () => {
  const legacy = (calls: string[] = []) => ({ complete: async (p: string) => { calls.push(p); return "respuesta"; } });

  it("se usa si no hay sample, sin elegir modelo ni buscar", async () => {
    const calls: string[] = [];
    const res = await provider(legacy(calls)).complete({ messages, effort: "deep" }, { apiKey: "", model: "" });
    expect(res.text).toBe("respuesta");
    expect(calls[0]).toContain("REGLAS");
  });

  it("no promete búsqueda web ahí", async () => {
    await expect(provider(legacy()).complete({ messages, web: true }, { apiKey: "", model: "" }))
      .rejects.toMatchObject({ code: "config" });
  });

  it("sample tiene prioridad si están los dos", async () => {
    const both = { ...legacy(), use: async () => null };
    expect((await detectRuntime(both))?.kind).toBe("complete");
    const sample = Object.assign(async () => ({ text: "x" }), { limits: async () => ({}) });
    expect((await detectRuntime({ ...both, use: async () => sample }))?.kind).toBe("sample");
  });
});

describe("cuánto se usó en la sesión", () => {
  it("cuenta cada llamada, la fuerte y la búsqueda aparte", async () => {
    resetUsage();
    const f = fakeSample();
    const p = provider(f.global);
    await p.complete({ messages }, { apiKey: "", model: "" });
    await p.complete({ messages, effort: "deep", web: true }, { apiKey: "", model: "" });
    expect({ ...usage }).toEqual({ fast: 1, deep: 1, web: 1 });
  });

  it("una llamada que falla no cuenta", async () => {
    resetUsage();
    const g = { use: async () => Object.assign(async () => { throw { code: "rate_limited" }; }, { limits: async () => ({}) }) };
    await provider(g).complete({ messages }, { apiKey: "", model: "" }).catch(() => {});
    expect({ ...usage }).toEqual({ fast: 0, deep: 0, web: 0 });
  });
});

describe("capturas de pantalla", () => {
  const png = new Blob(["x"], { type: "image/png" });
  it("las pasa a Claude cuando puede leer imágenes", async () => {
    const f = fakeSample({ text: "ok" }, { webSearch: true, images: true } as never);
    await provider(f.global).complete({ messages, images: [png] }, { apiKey: "", model: "" });
    expect(f.calls[0].opts.images).toEqual([png]);
  });
  it("si este Claude no lee imágenes, lo dice en vez de mandar el texto sin ellas", async () => {
    const f = fakeSample({ text: "ok" }, { webSearch: true } as never);
    await expect(provider(f.global).complete({ messages, images: [png] }, { apiKey: "", model: "" }))
      .rejects.toMatchObject({ code: "config" });
    expect(f.calls).toHaveLength(0);
  });
  it("sin imágenes no manda ese campo", async () => {
    const f = fakeSample({ text: "ok" }, { webSearch: true, images: true } as never);
    await provider(f.global).complete({ messages }, { apiKey: "", model: "" });
    expect(f.calls[0].opts.images).toBeUndefined();
  });
});
