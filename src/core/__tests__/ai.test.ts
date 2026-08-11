import { describe, expect, it } from "vitest";
import { extractResponseText, mapGeminiError, mapTransportError, parseModelList } from "../ai/providers/gemini";
import { AIProviderError } from "../ai/AIProvider";
import { extractJson } from "../ai/AIProvider";
import { connectionTestRequest, pickDefaultModel } from "../ai/providers";

describe("mapGeminiError (taxonomía de errores)", () => {
  const body = (message: string) => ({ error: { message } });

  it("modelo retirado por Google → 'model-unavailable' con mensaje claro, NUNCA 'cuota'", () => {
    const e = mapGeminiError(400, body("This model is no longer available to new users."), "gemini-2.5-flash");
    expect(e.code).toBe("model-unavailable");
    expect(e.message).toContain("gemini-2.5-flash");
    expect(e.message).toContain("Ajustes");
    expect(e.message).not.toMatch(/plan gratuito|cuota/i);
  });

  it("modelo inexistente (404) → 'model-unavailable'", () => {
    expect(mapGeminiError(404, null, "gemini-x").code).toBe("model-unavailable");
  });

  it("API key inválida → 'auth' aunque el status sea 400", () => {
    const e = mapGeminiError(400, body("API key not valid. Please pass a valid API key."), "m");
    expect(e.code).toBe("auth");
  });

  it("clasifica 401 / 403 / 429 / 5xx correctamente", () => {
    expect(mapGeminiError(401, null, "m").code).toBe("auth");
    expect(mapGeminiError(403, null, "m").code).toBe("forbidden");
    expect(mapGeminiError(429, null, "m").code).toBe("rate-limit");
    expect(mapGeminiError(500, null, "m").code).toBe("server");
    expect(mapGeminiError(503, null, "m").code).toBe("server");
  });

  it("400 genérico → 'bad-request' incluyendo el mensaje real de Google", () => {
    const e = mapGeminiError(400, body("Invalid JSON payload"), "m");
    expect(e.code).toBe("bad-request");
    expect(e.message).toContain("Invalid JSON payload");
  });

  it("timeouts y fallos de red se distinguen entre sí", () => {
    expect(mapTransportError({ name: "TimeoutError" }).code).toBe("timeout");
    expect(mapTransportError({ name: "AbortError" }).code).toBe("timeout");
    expect(mapTransportError(new TypeError("fetch failed")).code).toBe("network");
  });
});

describe("parseModelList (Model Discovery)", () => {
  it("filtra solo modelos con generateContent y normaliza ids", () => {
    const models = parseModelList({
      models: [
        { name: "models/gemini-a", displayName: "Gemini A", supportedGenerationMethods: ["generateContent"] },
        { name: "models/embedding-001", displayName: "Embeddings", supportedGenerationMethods: ["embedContent"] },
        { name: "models/gemini-b", supportedGenerationMethods: ["generateContent", "countTokens"] },
      ],
    });
    expect(models.map((m) => m.id)).toEqual(["gemini-a", "gemini-b"]);
    expect(models.find((m) => m.id === "gemini-b")!.label).toBe("gemini-b"); // sin displayName → id
    expect(models.some((m) => m.id.includes("embedding"))).toBe(false);
  });

  it("tolera respuestas vacías o malformadas sin lanzar", () => {
    expect(parseModelList({})).toEqual([]);
    expect(parseModelList({ models: [{ name: "models/x" }] })).toEqual([]);
  });
});

describe("extractResponseText", () => {
  it("devuelve el texto cuando la respuesta viene completa", () => {
    expect(extractResponseText({ candidates: [{ content: { parts: [{ text: "hola" }] } }] })).toBe("hola");
  });

  it("MAX_TOKENS con texto vacío da un mensaje específico y accionable, no el genérico", () => {
    try {
      extractResponseText({ candidates: [{ content: { parts: [] }, finishReason: "MAX_TOKENS" }] });
      throw new Error("no lanzó");
    } catch (e) {
      expect(e).toBeInstanceOf(AIProviderError);
      expect((e as AIProviderError).code).toBe("empty");
      expect((e as AIProviderError).message).toMatch(/razonando/i);
      expect((e as AIProviderError).message).not.toMatch(/motivo: MAX_TOKENS/);
      // La misma ruta se dispara en "Probar conexión", donde no hay ninguna
      // oferta: el mensaje no debe dar por sentado que el problema es el
      // largo del texto pegado.
      expect((e as AIProviderError).message).not.toMatch(/la oferta pegada/i);
    }
  });

  it("bloqueo de seguridad reporta el motivo real, no MAX_TOKENS", () => {
    try {
      extractResponseText({ promptFeedback: { blockReason: "SAFETY" } });
      throw new Error("no lanzó");
    } catch (e) {
      expect((e as AIProviderError).message).toMatch(/motivo: SAFETY/);
    }
  });
});

describe("connectionTestRequest", () => {
  it("no impone tope de tokens: los modelos que razonan lo gastarían pensando", () => {
    // El tope de 10 hacía que "Probar conexión" fallara SIEMPRE contra
    // cualquier modelo actual, que consume ese presupuesto razonando antes
    // de escribir una sola palabra.
    expect(connectionTestRequest().maxOutputTokens).toBeUndefined();
  });

  it("pide una respuesta mínima, para que la prueba sea barata", () => {
    expect(connectionTestRequest().messages).toHaveLength(1);
  });
});

describe("pickDefaultModel (default que no envejece solo)", () => {
  // Tal como llega de Model Discovery: ordenada alfabéticamente por etiqueta,
  // que es justamente lo que hacía que se eligiera el Flash más viejo.
  const listaReal = [
    { id: "gemini-2.5-flash" },
    { id: "gemini-2.5-flash-lite" },
    { id: "gemini-2.5-pro" },
    { id: "gemini-3.5-flash" },
    { id: "gemini-3.5-flash-lite" },
    { id: "gemini-3.6-flash" },
  ];

  it("elige el Flash de versión más alta, no el primero de la lista", () => {
    expect(pickDefaultModel(listaReal)).toBe("gemini-3.6-flash");
  });

  it("prefiere estable antes que preview aunque el preview sea más nuevo", () => {
    expect(pickDefaultModel([
      { id: "gemini-3.6-flash" },
      { id: "gemini-4.0-flash-preview" },
    ])).toBe("gemini-3.6-flash");
  });

  it("compara versiones como números: 10 es más nuevo que 9", () => {
    expect(pickDefaultModel([
      { id: "gemini-9.0-flash" },
      { id: "gemini-10.0-flash" },
    ])).toBe("gemini-10.0-flash");
  });

  it("cae en Pro si el proveedor no ofrece ningún Flash", () => {
    expect(pickDefaultModel([{ id: "gemini-2.5-pro" }])).toBe("gemini-2.5-pro");
  });

  it("no revienta con una lista vacía", () => {
    expect(pickDefaultModel([])).toBe("");
  });
});

describe("extractJson", () => {
  it("extrae JSON aunque venga con fences de markdown y texto alrededor", () => {
    expect(extractJson<{ a: number }>('Claro:\n```json\n{"a": 1}\n```\nListo.')).toEqual({ a: 1 });
  });
  it("extrae arrays", () => {
    expect(extractJson<number[]>("[1,2,3]")).toEqual([1, 2, 3]);
  });
  it("lanza cuando no hay JSON", () => {
    expect(() => extractJson("sin json aquí")).toThrow();
  });
});
