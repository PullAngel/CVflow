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
});
