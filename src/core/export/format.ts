/** Text shared by every exporter and the preview, so they cannot drift apart. */
import type { ResumeSnapshot, SnapshotSection } from "../domain/model";

/**
 * A flat list as rendered: one row, or one row per group, each with its label
 * apart so an exporter can style it. `inline` stays the source of order (the AI
 * reorders it, the editor edits it), so groups appear in the order their first
 * item does and the rest go last.
 */
export function groupedLines(section: SnapshotSection, separator: string): { label: string; text: string }[] {
  const { inline, groups } = section;
  if (!inline.length) return [];
  if (!groups) return [{ label: "", text: inline.join(separator) }];

  const byGroup = new Map<string, string[]>();
  for (const name of inline) {
    const group = groups[name.toLowerCase()] ?? "";
    byGroup.set(group, [...(byGroup.get(group) ?? []), name]);
  }
  const loose = byGroup.get("");
  byGroup.delete("");
  const rows = [...byGroup].map(([label, names]) => ({ label, text: names.join(separator) }));
  return loose ? [...rows, { label: "", text: loose.join(separator) }] : rows;
}

/** The same rows as plain lines: "Grupo: a, b". */
export function inlineLines(section: SnapshotSection, separator: string): string[] {
  return groupedLines(section, separator).map((r) => (r.label ? `${r.label}: ${r.text}` : r.text));
}

/** An address as a person reads it: no protocol, no www, no closing slash. */
export function displayUrl(url: string): string {
  return url.trim().replace(/^https?:\/\//i, "").replace(/^www\./i, "").replace(/\/+$/, "");
}

export interface ContactPart { text: string; url?: string }

/** Email, phone and location first, then each link behind its own label, with the full address to tap. */
export function contactParts(s: ResumeSnapshot): ContactPart[] {
  const links = s.links.filter((l) => l.url.trim()).map((l) => {
    const shown = displayUrl(l.url);
    return { text: l.label ? `${l.label}: ${shown}` : shown, url: /^https?:\/\//i.test(l.url) ? l.url : `https://${l.url.trim()}` };
  });
  return [...(s.contactLine ? [{ text: s.contactLine }] : []), ...links];
}

export function contactText(s: ResumeSnapshot): string {
  return contactParts(s).map((p) => p.text).join("  ·  ");
}

/** The photo as bytes, for formats that embed the file rather than the data URL. */
export function photoBytes(dataUrl: string): { type: "jpg" | "png"; data: Uint8Array } {
  const [head, body] = dataUrl.split(",");
  const bin = atob(body);
  const data = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) data[i] = bin.charCodeAt(i);
  return { type: /png/.test(head) ? "png" : "jpg", data };
}
