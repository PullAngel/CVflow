/** Markdown & plain-text exporters — pure functions over ResumeSnapshot. */
import type { ResumeSnapshot } from "../domain/model";
import { inlineLines } from "./format";

export function toMarkdown(s: ResumeSnapshot): string {
  const lines: string[] = [];
  lines.push(`# ${s.fullName}`);
  if (s.headline) lines.push(`**${s.headline}**`);
  if (s.contactLine) lines.push(s.contactLine);
  if (s.links.length) lines.push(s.links.map((l) => `[${l.label}](${l.url})`).join(" · "));
  for (const sec of s.sections) {
    lines.push("", `## ${sec.title}`);
    // Two trailing spaces: a Markdown line break.
    if (sec.inline.length) lines.push(inlineLines(sec, " · ").join("  \n"));
    for (const item of sec.items) {
      if (item.title) lines.push("", `### ${item.title}`);
      if (item.subtitle) lines.push(`*${item.subtitle}*`);
      if (item.body) lines.push("", item.body);
      for (const b of item.bullets) if (b.trim()) lines.push(`- ${b}`);
      if (item.meta) lines.push("", `> ${item.meta}`);
    }
  }
  return lines.join("\n").replace(/\n{3,}/g, "\n\n") + "\n";
}

export function toPlainText(s: ResumeSnapshot): string {
  const lines: string[] = [];
  lines.push(s.fullName.toUpperCase());
  if (s.headline) lines.push(s.headline);
  if (s.contactLine) lines.push(s.contactLine);
  if (s.links.length) lines.push(s.links.map((l) => `${l.label}: ${l.url}`).join(" | "));
  for (const sec of s.sections) {
    lines.push("", sec.title.toUpperCase(), "-".repeat(sec.title.length));
    lines.push(...inlineLines(sec, ", "));
    for (const item of sec.items) {
      if (item.title) lines.push("", item.title);
      if (item.subtitle) lines.push(item.subtitle);
      if (item.body) lines.push(item.body);
      for (const b of item.bullets) if (b.trim()) lines.push(`* ${b}`);
      if (item.meta) lines.push(item.meta);
    }
  }
  return lines.join("\n").replace(/\n{3,}/g, "\n\n") + "\n";
}
