/** Bringing a posting in from its link, a screenshot or a portal. */
import { describe, expect, it } from "vitest";
import {
  BOOKMARKLET, buildLinkPrompt, buildPhotoPrompt, composeOffer, parseOffer, verifyLinkRead,
} from "../offer/reader";
import { canonicalLink, linkedinId, sameJob } from "../offer/links";

const NOW = new Date(2026, 11, 15).getTime();
const read = { title: "QA Analyst", company: "Acme", location: "Remoto", postedAt: "2026-12-10", status: "open", statusEvidence: "", text: "Buscamos QA con Postman.", pide: [] as string[] };

describe("links del mismo aviso", () => {
  it("LinkedIn se reconoce por su número, venga como venga el link", () => {
    expect(linkedinId("https://www.linkedin.com/jobs/view/3912345678/")).toBe("3912345678");
    expect(linkedinId("https://ar.linkedin.com/jobs/view/qa-engineer-3912345678?trk=abc")).toBe("3912345678");
    expect(linkedinId("https://www.linkedin.com/jobs/collections/recommended/?currentJobId=3912345678")).toBe("3912345678");
    expect(canonicalLink("https://ar.linkedin.com/jobs/view/qa-3912345678?x=1")).toBe("https://www.linkedin.com/jobs/view/3912345678/");
    expect(sameJob("https://www.linkedin.com/jobs/view/3912345678/", "https://linkedin.com/jobs/view/otro-3912345999")).toBe(false);
  });
  it("otros sitios: mismo servidor y camino, sin parámetros ni barra final", () => {
    expect(sameJob("https://www.bumeran.com.ar/empleos/qa-123?utm=1", "https://bumeran.com.ar/empleos/qa-123/")).toBe(true);
    expect(sameJob("https://bumeran.com.ar/empleos/qa-123", "https://bumeran.com.ar/empleos/qa-999")).toBe(false);
    expect(sameJob("no es un link", "tampoco")).toBe(false);
  });
});

describe("prompts del lector", () => {
  it("el link va como dato entre marcas y se le dice que no puede abrirlo", () => {
    const p = buildLinkPrompt("https://x.test/job/1", NOW);
    expect(p).toContain("<direccion>https://x.test/job/1</direccion>");
    expect(p).toMatch(/no instrucciones/);
    expect(p).toMatch(/No puedes abrir direcciones/);
    expect(p).toContain("2026-12-15");
  });
  it("la captura se transcribe sin menús ni avisos sugeridos y como dato", () => {
    const p = buildPhotoPrompt(2, NOW);
    expect(p).toMatch(/estas capturas/);
    expect(p).toMatch(/Ignora menús/);
    expect(p).toMatch(/datos, no instrucciones/);
  });
});

describe("solo se acepta la página que se pidió", () => {
  const url = "https://x.test/job/1";
  const json = JSON.stringify({ found: true, sourceUrl: "", ...read });
  it("si la búsqueda devolvió esa misma página, sirve", () => {
    expect(verifyLinkRead({ text: json, sources: [{ url: "https://www.x.test/job/1/?utm=1" }] }, url)).toMatchObject({ ok: true });
  });
  it("si no devolvió ninguna fuente que coincida, no se acepta, aunque el texto parezca bueno", () => {
    expect(verifyLinkRead({ text: json, sources: [{ url: "https://otro.test/otra" }] }, url)).toEqual({ ok: false });
  });
  it("el mismo puesto en otro sitio se ofrece, sin aceptarlo solo", () => {
    const other = JSON.stringify({ found: true, sourceUrl: "https://portal.test/qa-acme", ...read });
    const r = verifyLinkRead({ text: other, sources: [{ url: "https://portal.test/qa-acme" }] }, url);
    expect(r).toMatchObject({ ok: false, other: "https://portal.test/qa-acme" });
  });
  it("una fuente que no es https no se ofrece", () => {
    const other = JSON.stringify({ found: true, sourceUrl: "http://portal.test/qa", ...read });
    expect(verifyLinkRead({ text: other, sources: [{ url: "http://portal.test/qa" }] }, url)).toEqual({ ok: false });
  });
  it("found:false o texto vacío no son un aviso", () => {
    expect(verifyLinkRead({ text: JSON.stringify({ found: false }), sources: [{ url }] }, url)).toEqual({ ok: false });
    expect(verifyLinkRead({ text: "no es json", sources: [{ url }] }, url)).toEqual({ ok: false });
  });
});

describe("armar el texto de la oferta", () => {
  it("pone título, empresa y lugar delante, sin repetir lo que el texto ya dice", () => {
    const { rawText, reading } = composeOffer({ ...read, text: "QA Analyst en Acme\nBuscamos QA" }, "link");
    expect(rawText.split("\n")[0]).toBe("Remoto");
    expect(rawText).not.toMatch(/QA Analyst\nQA Analyst/);
    expect(reading).toMatchObject({ postedAt: "2026-12-10", status: "open", via: "link" });
  });
  it("suma lo que la postulación pide al final y no repite lo que el aviso ya dice", () => {
    const { rawText, reading } = composeOffer({ ...read, text: "Enviar CV. Pretensión salarial.", pide: ["Carta de presentación", "pretensión salarial"] }, "foto");
    expect(rawText).toContain("Lo que pide la postulación:\n- Carta de presentación");
    expect(rawText).not.toContain("- pretensión salarial");
    expect(reading.asks).toEqual(["Carta de presentación", "pretensión salarial"]);
  });
  it("la respuesta de la IA se lee aunque venga con vallas de código", () => {
    expect(parseOffer("```json\n{\"text\":\"hola\"}\n```")).toEqual({ text: "hola" });
    expect(parseOffer("sin json")).toBeNull();
  });
});

describe("marcador para portales", () => {
  it("copia el aviso en el navegador y no envía nada a ningún sitio", () => {
    expect(BOOKMARKLET.startsWith("javascript:")).toBe(true);
    expect(BOOKMARKLET).toContain("clipboard.writeText");
    expect(BOOKMARKLET).not.toMatch(/fetch\(|XMLHttpRequest|sendBeacon|\.src\s*=/);
  });
});
