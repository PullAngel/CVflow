/** What a reader (an ATS, a person copying text) gets back out of the exported PDF. */
import * as pdfjs from "pdfjs-dist/legacy/build/pdf.mjs";
import { describe, expect, it } from "vitest";
import { buildResume } from "../tailor/buildResume";
import { buildDemoBase, buildDemoProfiles } from "../demo/demoData";
import { pdfDefinition } from "../export/pdf";
import { pdfToText } from "../import/pdfText";
import type { ResumeSnapshot } from "../domain/model";

async function render(s: ResumeSnapshot): Promise<string> {
  const pdfMake = (await import("pdfmake/build/pdfmake")).default as any;
  const fonts = (await import("pdfmake/build/vfs_fonts")).default as any;
  pdfMake.vfs = fonts.pdfMake?.vfs ?? fonts.vfs;
  const data: Uint8Array = await new Promise((resolve) => pdfMake.createPdf(pdfDefinition(s)).getBuffer(resolve));
  return pdfToText(new Uint8Array(data).slice().buffer as ArrayBuffer, pdfjs);
}

const base = buildResume(buildDemoBase(), buildDemoProfiles()[0]);

describe("PDF exportado", () => {
  it("conserva 'fi' y 'fl' al leer el texto (una palabra clave rota no la encuentra un ATS)", async () => {
    const s: ResumeSnapshot = { ...base, headline: "Perfil con flujos y específica oficina workflow" };
    const read = await render(s);
    expect(read).toContain("Perfil con flujos y específica oficina workflow");
  }, 30_000);

  it("18. releído, trae nombre, titular y contacto arriba, y cada trabajo con lo suyo", async () => {
    const s = { ...base, headline: "Objetivo: Analista QA · Tester" };
    const read = (await render(s)).replace(/\s+/g, " ");
    const at = (t: string) => read.indexOf(t.replace(/\s+/g, " "));
    const jobs = s.sections.find((x) => x.sectionId === "experience")!.items;
    expect(at(s.fullName)).toBeGreaterThanOrEqual(0);
    expect(at(s.headline)).toBeGreaterThan(at(s.fullName));
    expect(at(s.contactLine.split(" · ")[0])).toBeGreaterThan(at(s.fullName));
    expect(at(s.contactLine.split(" · ")[0])).toBeLessThan(at(s.sections[0].title));
    jobs.forEach((j, i) => {
      const next = jobs[i + 1] ? at(jobs[i + 1].title) : Infinity;
      expect(at(j.title)).toBeGreaterThan(0);
      for (const b of j.bullets) { expect(at(b)).toBeGreaterThan(at(j.title)); expect(at(b)).toBeLessThan(next); }
    });
  }, 30_000);

  it("un trabajo más largo que una hoja llega entero", async () => {
    const s = structuredClone(base);
    const job = s.sections.find((x) => x.sectionId === "experience")!.items[0];
    job.bullets = Array.from({ length: 80 }, (_, i) => `Logro número ${i + 1} de una lista larga`);
    const read = await render(s);
    for (const n of [1, 40, 60, 80]) expect(read).toContain(`Logro número ${n} de una lista larga`);
  }, 30_000);
});
