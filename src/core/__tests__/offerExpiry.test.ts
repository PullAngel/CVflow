/** Is the posting still open? Closed or stale ones are marked, and never offered in searches. */
import { describe, expect, it } from "vitest";
import { ageDays, expiry, hiddenLabel, isCurrent, postedLabel } from "../offer/expiry";

const NOW = new Date(2026, 11, 15, 12).getTime();
const daysAgo = (n: number) => {
  const d = new Date(NOW - n * 864e5);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

describe("antigüedad", () => {
  it("cuenta los días desde la fecha de publicación", () => {
    expect(ageDays(daysAgo(10), NOW)).toBe(10);
    expect(ageDays("sin fecha", NOW)).toBeNull();
    expect(ageDays("", NOW)).toBeNull();
  });
});

describe("avisos vencidos", () => {
  it("lo dicho por el propio aviso manda", () => {
    expect(expiry("Software QA\nEste aviso ya no acepta postulaciones.", null, NOW)?.level).toBe("closed");
    expect(expiry("This job has expired", null, NOW)?.level).toBe("closed");
  });
  it("lo que lee el lector (estado cerrado) también", () => {
    const meta = { sig: "Texto", postedAt: "", status: "closed" as const, evidence: "Cerrada el 1/12", asks: [], via: "" };
    expect(expiry("Texto del aviso", { ...meta, sig: "Texto del aviso" }, NOW)?.reason).toContain("Cerrada el 1/12");
  });
  it("más de 30 días se avisa como posiblemente cerrado", () => {
    const meta = { sig: "Aviso", postedAt: daysAgo(45), status: "unknown" as const, evidence: "", asks: [], via: "" };
    expect(expiry("Aviso", meta, NOW)?.level).toBe("old");
    expect(expiry("Aviso", { ...meta, postedAt: daysAgo(5) }, NOW)).toBeNull();
  });
  it("una lectura vieja no se aplica a otro texto", () => {
    const meta = { sig: "Otro aviso", postedAt: daysAgo(90), status: "closed" as const, evidence: "", asks: [], via: "" };
    expect(expiry("Un texto distinto", meta, NOW)).toBeNull();
  });
});

describe("qué entra a la lista de Buscar", () => {
  const job = (o: Partial<{ postedAt: string; status: string; text: string }> = {}) =>
    ({ postedAt: daysAgo(3), status: "open", text: "QA Analyst", ...o });
  it("acepta uno reciente y abierto", () => { expect(isCurrent(job(), 30, NOW)).toBe(true); });
  it("rechaza el cerrado, el sin fecha y el más viejo que el filtro", () => {
    expect(isCurrent(job({ status: "closed" }), 30, NOW)).toBe(false);
    expect(isCurrent(job({ postedAt: "" }), 30, NOW)).toBe(false);
    expect(isCurrent(job({ postedAt: daysAgo(20) }), 15, NOW)).toBe(false);
    expect(isCurrent(job({ text: "Ya no acepta postulaciones" }), 30, NOW)).toBe(false);
  });
});

describe("textos", () => {
  it("etiqueta la publicación", () => {
    expect(postedLabel({ postedAt: daysAgo(0), status: "open" }, NOW)).toBe("Publicada hoy · sigue abierta");
    expect(postedLabel({ postedAt: daysAgo(4), status: "unknown" }, NOW)).toBe("Publicada hace 4 días");
    expect(postedLabel({ postedAt: "", status: "unknown" }, NOW)).toBe("");
  });
  it("cuenta lo oculto en singular y plural", () => {
    expect(hiddenLabel(1)).toContain("1 aviso ");
    expect(hiddenLabel(3)).toContain("3 avisos");
  });
});
