/**
 * PDF exporter — ATS-first, lazily loaded.
 *
 * ATS decisions: single column, real selectable text, standard fonts,
 * no tables/icons/graphics, generous but conventional structure.
 * Metadata (`info`) is explicit and clean: title, author, subject, keywords
 * and language — nothing else (no producer noise beyond the library's own).
 *
 * pdfmake (~1 MB) is imported dynamically so it never affects app start-up
 * on mid-range phones.
 */
import type { ResumeSnapshot } from "../domain/model";
import { contactText, inlineLines } from "./format";
import { saveFile } from "./save";

export async function toPdf(s: ResumeSnapshot, filename: string): Promise<void> {
  const pdfMakeModule = await import("pdfmake/build/pdfmake");
  const pdfFontsModule = await import("pdfmake/build/vfs_fonts");
  const pdfMake = (pdfMakeModule as any).default ?? pdfMakeModule;
  const fonts = (pdfFontsModule as any).default ?? pdfFontsModule;
  pdfMake.vfs = fonts.pdfMake?.vfs ?? fonts.vfs;
  const bytes: Uint8Array = await new Promise((resolve) => pdfMake.createPdf(pdfDefinition(s) as any).getBuffer(resolve));
  await saveFile(filename, new Blob([bytes as BlobPart], { type: "application/pdf" }));
}

/** Apart from the download so a test can render it and read it back. */
export function pdfDefinition(s: ResumeSnapshot) {
  const content: any[] = [];

  content.push({ text: s.fullName, style: "name" });
  if (s.headline) content.push({ text: s.headline, style: "headline" });
  const contact = contactText(s);
  if (contact) content.push({ text: contact, style: "contact" });

  for (const sec of s.sections) {
    content.push({ text: sec.title, style: "sectionTitle" });
    for (const line of inlineLines(sec, " · ")) content.push({ text: line, style: "body" });
    for (const item of sec.items) {
      if (item.title) content.push({ text: item.title, style: "itemTitle" });
      if (item.subtitle) content.push({ text: item.subtitle, style: "itemSubtitle" });
      if (item.body) content.push({ text: item.body, style: "body" });
      if (item.bullets.length) {
        content.push({ ul: item.bullets.filter((b) => b.trim()), style: "body", margin: [8, 1, 0, 2] });
      }
      if (item.meta) content.push({ text: item.meta, style: "meta" });
    }
  }

  return {
    info: {
      title: `${s.fullName} — CV`,
      author: s.fullName,
      subject: s.headline || "Curriculum Vitae",
      keywords: s.atsKeywords.join(", "),
      creator: "CVFlow",
    },
    pageSize: "A4",
    pageMargins: [44, 40, 44, 40] as [number, number, number, number],
    defaultStyle: { font: "Roboto", fontSize: 9.5, lineHeight: 1.25, color: "#1a1a1a" },
    styles: {
      name: { fontSize: 19, bold: true, margin: [0, 0, 0, 1] },
      headline: { fontSize: 10.5, color: "#444444", margin: [0, 0, 0, 2] },
      contact: { fontSize: 8.5, color: "#555555", margin: [0, 0, 0, 6] },
      sectionTitle: { fontSize: 11, bold: true, margin: [0, 10, 0, 3], color: "#111111" },
      itemTitle: { fontSize: 10, bold: true, margin: [0, 5, 0, 0] },
      itemSubtitle: { fontSize: 8.5, color: "#555555", margin: [0, 0, 0, 2] },
      body: { margin: [0, 0, 0, 2] },
      meta: { fontSize: 8.5, color: "#555555", italics: true, margin: [0, 0, 0, 2] },
    },
    content,
  };
}
