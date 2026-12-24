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
import { contactParts, groupedLines } from "./format";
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

const ACCENT = "#1f4e79";
const RULE = "#c9d3df";
const PAGE_WIDTH = 595 - 88; // A4 minus both margins
const PHOTO = 64;

/** Apart from the download so a test can render it and read it back. */
export function pdfDefinition(s: ResumeSnapshot) {
  const content: any[] = [];

  // Header: name, headline and contact on the left; the photo, if any, on the right.
  const contact = contactParts(s).flatMap((part, i) => [
    ...(i ? [{ text: "  ·  " }] : []),
    part.url ? { text: part.text, link: part.url, color: ACCENT } : { text: part.text },
  ]);
  const heading: any[] = [{ text: s.fullName, style: "name" }];
  if (s.headline) heading.push({ text: s.headline, style: "headline" });
  if (contact.length) heading.push({ text: contact, style: "contact" });
  content.push(s.photo
    ? { columns: [{ stack: heading, width: "*" }, { image: s.photo, width: PHOTO, height: PHOTO, margin: [10, 0, 0, 0] }], columnGap: 6 }
    : { stack: heading });

  const fits = (item: ResumeSnapshot["sections"][number]["items"][number]) =>
    [item.title, item.subtitle, item.body, item.meta, ...item.bullets].reduce((n, t) => n + Math.ceil(t.length / 95), 0) < 25;

  for (const sec of s.sections) {
    const rows = groupedLines(sec, " · ").map((r) => ({
      text: r.label ? [{ text: `${r.label}: `, bold: true }, { text: r.text }] : r.text,
      style: "body",
    }));
    const items = sec.items.map((item) => {
      const stack: any[] = [];
      if (item.title) stack.push({ text: item.title, style: "itemTitle" });
      if (item.subtitle) stack.push({ text: item.subtitle, style: "itemSubtitle" });
      if (item.body) stack.push({ text: item.body, style: "body" });
      if (item.bullets.some((b) => b.trim())) stack.push({ ul: item.bullets.filter((b) => b.trim()), style: "body", margin: [8, 1, 0, 2] });
      if (item.meta) stack.push({ text: item.meta, style: "meta" });
      // Kept together only while it can fit: a block taller than the page that
      // must not break loses what does not fit.
      return { stack, unbreakable: fits(item), margin: [0, 5, 0, 0] };
    });
    // The title travels with whatever comes first under it: never a heading alone at the foot of a page.
    const head = { stack: [
      { text: sec.title, style: "sectionTitle" },
      { canvas: [{ type: "line", x1: 0, y1: 0, x2: PAGE_WIDTH, y2: 0, lineWidth: 0.6, lineColor: RULE }], margin: [0, 0, 0, 3] },
      ...rows,
      ...(items[0] ? [items[0]] : []),
    ], unbreakable: !sec.items[0] || fits(sec.items[0]) };
    content.push(head, ...items.slice(1));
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
    defaultStyle: { font: "Roboto", fontSize: 9.5, lineHeight: 1.28, color: "#1a1a1a" },
    styles: {
      name: { fontSize: 23, bold: true, color: "#101820", margin: [0, 0, 0, 2] },
      headline: { fontSize: 11, color: ACCENT, margin: [0, 0, 0, 3] },
      contact: { fontSize: 8.5, color: "#555555", margin: [0, 0, 0, 8] },
      sectionTitle: { fontSize: 11, bold: true, color: ACCENT, characterSpacing: 0.3, margin: [0, 11, 0, 2] },
      itemTitle: { fontSize: 10, bold: true },
      itemSubtitle: { fontSize: 8.5, color: "#555555", margin: [0, 0, 0, 2] },
      body: { margin: [0, 0, 0, 2] },
      meta: { fontSize: 8.5, color: "#555555", italics: true, margin: [0, 0, 0, 2] },
    },
    content,
  };
}
