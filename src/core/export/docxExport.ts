/** DOCX exporter — ATS-safe single column, clean core properties. Lazy-loaded. */
import { saveFile } from "./save";
import type { ResumeSnapshot } from "../domain/model";
import { contactParts, groupedLines, photoBytes } from "./format";

const ACCENT = "1F4E79";
const RULE = "C9D3DF";
const PHOTO_PX = 84; // about 2.2 cm

/** Apart from the download so a test can pack it and look inside. */
export async function buildDocx(s: ResumeSnapshot) {
  const docx = await import("docx");
  const {
    Document, Paragraph, TextRun, HeadingLevel, ExternalHyperlink, ImageRun, BorderStyle,
    HorizontalPositionAlign, HorizontalPositionRelativeFrom, VerticalPositionRelativeFrom, TextWrappingType, TextWrappingSide,
  } = docx;

  const children: InstanceType<typeof Paragraph>[] = [];
  const run = (text: string, o: { bold?: boolean; size?: number; color?: string; italics?: boolean } = {}) =>
    new TextRun({ text, bold: o.bold, italics: o.italics, size: (o.size ?? 10) * 2, color: o.color });
  const para = (text: string, o: { bold?: boolean; size?: number; color?: string; italics?: boolean; bullet?: boolean; after?: number } = {}) =>
    new Paragraph({
      ...(o.bullet ? { bullet: { level: 0 } } : {}),
      ...(o.after !== undefined ? { spacing: { after: o.after } } : {}),
      children: [run(text, o)],
    });

  // The photo floats to the right of the name, so the text stays one plain column.
  const photo = s.photo ? photoBytes(s.photo) : null;
  children.push(new Paragraph({
    heading: HeadingLevel.TITLE,
    children: [
      ...(photo ? [new ImageRun({
        type: photo.type, data: photo.data, transformation: { width: PHOTO_PX, height: PHOTO_PX },
        floating: {
          horizontalPosition: { relative: HorizontalPositionRelativeFrom.MARGIN, align: HorizontalPositionAlign.RIGHT },
          verticalPosition: { relative: VerticalPositionRelativeFrom.PARAGRAPH, offset: 0 },
          wrap: { type: TextWrappingType.SQUARE, side: TextWrappingSide.LEFT },
        },
      })] : []),
      run(s.fullName, { bold: true, size: 22, color: "101820" }),
    ],
  }));
  if (s.headline) children.push(para(s.headline, { size: 11, color: ACCENT }));
  const parts = contactParts(s);
  if (parts.length) {
    children.push(new Paragraph({
      spacing: { after: 80 },
      children: parts.flatMap((p, i) => [
        ...(i ? [run("  ·  ", { size: 9, color: "555555" })] : []),
        p.url
          ? new ExternalHyperlink({ link: p.url, children: [run(p.text, { size: 9, color: ACCENT })] })
          : run(p.text, { size: 9, color: "555555" }),
      ]),
    }));
  }

  for (const sec of s.sections) {
    children.push(new Paragraph({
      heading: HeadingLevel.HEADING_1, keepNext: true,
      spacing: { before: 240, after: 80 },
      border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: RULE, space: 2 } },
      children: [run(sec.title, { bold: true, size: 12, color: ACCENT })],
    }));
    for (const row of groupedLines(sec, " · ")) {
      children.push(new Paragraph({
        spacing: { after: 40 },
        children: row.label ? [run(`${row.label}: `, { bold: true }), run(row.text)] : [run(row.text)],
      }));
    }
    for (const item of sec.items) {
      if (item.title) children.push(new Paragraph({ keepNext: true, spacing: { before: 100 }, children: [run(item.title, { bold: true, size: 10.5 })] }));
      if (item.subtitle) children.push(para(item.subtitle, { size: 9, color: "555555", after: 40 }));
      if (item.body) children.push(para(item.body));
      for (const b of item.bullets) if (b.trim()) children.push(para(b, { bullet: true }));
      if (item.meta) children.push(para(item.meta, { size: 9, color: "555555", italics: true }));
    }
  }

  return new Document({
    title: `${s.fullName} — CV`,
    creator: s.fullName,
    subject: s.headline || "Curriculum Vitae",
    keywords: s.atsKeywords.join(", "),
    sections: [{ properties: { page: { margin: { top: 900, bottom: 900, left: 1000, right: 1000 } } }, children }],
  });
}

export async function toDocx(s: ResumeSnapshot, filename: string): Promise<void> {
  const { Packer } = await import("docx");
  await saveFile(filename, await Packer.toBlob(await buildDocx(s)));
}
