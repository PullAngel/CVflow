/** DOCX exporter — ATS-safe single column, clean core properties. Lazy-loaded. */
import type { ResumeSnapshot } from "../domain/model";

export async function toDocx(s: ResumeSnapshot, filename: string): Promise<void> {
  const { Document, Packer, Paragraph, TextRun, HeadingLevel } = await import("docx");

  const children: InstanceType<typeof Paragraph>[] = [];
  const para = (text: string, opts: { bold?: boolean; size?: number; color?: string; bullet?: boolean } = {}) =>
    new Paragraph({
      ...(opts.bullet ? { bullet: { level: 0 } } : {}),
      children: [new TextRun({ text, bold: opts.bold, size: (opts.size ?? 10) * 2, color: opts.color })],
    });

  children.push(new Paragraph({ heading: HeadingLevel.TITLE, children: [new TextRun({ text: s.fullName, size: 40, bold: true })] }));
  if (s.headline) children.push(para(s.headline, { size: 11, color: "444444" }));
  const contact = [s.contactLine, ...s.links.map((l) => l.url)].filter(Boolean).join("  ·  ");
  if (contact) children.push(para(contact, { size: 9, color: "555555" }));

  for (const sec of s.sections) {
    children.push(new Paragraph({
      heading: HeadingLevel.HEADING_1, spacing: { before: 220, after: 60 },
      children: [new TextRun({ text: sec.title, bold: true, size: 24, color: "111111" })],
    }));
    if (sec.inline.length) children.push(para(sec.inline.join(" · ")));
    for (const item of sec.items) {
      if (item.title) children.push(para(item.title, { bold: true, size: 10.5 }));
      if (item.subtitle) children.push(para(item.subtitle, { size: 9, color: "555555" }));
      if (item.body) children.push(para(item.body));
      for (const b of item.bullets) if (b.trim()) children.push(para(b, { bullet: true }));
      if (item.meta) children.push(para(item.meta, { size: 9, color: "555555" }));
    }
  }

  const doc = new Document({
    title: `${s.fullName} — CV`,
    creator: s.fullName,
    subject: s.headline || "Curriculum Vitae",
    keywords: s.atsKeywords.join(", "),
    sections: [{ children }],
  });

  const blob = await Packer.toBlob(doc);
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
