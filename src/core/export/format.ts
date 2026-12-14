/** Text shared by every exporter and the preview, so they cannot drift apart. */
import type { ResumeSnapshot, SnapshotSection } from "../domain/model";

/**
 * A flat list as rendered: one line, or one "Grupo: a, b" line per group.
 * `inline` stays the source of order (the AI reorders it, the editor edits it),
 * so groups appear in the order their first item does and the rest go last.
 */
export function inlineLines(section: SnapshotSection, separator: string): string[] {
  const { inline, groups } = section;
  if (!inline.length) return [];
  if (!groups) return [inline.join(separator)];

  const byGroup = new Map<string, string[]>();
  for (const name of inline) {
    const group = groups[name.toLowerCase()] ?? "";
    byGroup.set(group, [...(byGroup.get(group) ?? []), name]);
  }
  const loose = byGroup.get("");
  byGroup.delete("");
  const lines = [...byGroup].map(([group, names]) => `${group}: ${names.join(separator)}`);
  return loose ? [...lines, loose.join(separator)] : lines;
}

/** Email, phone, location and then each link behind its own label. */
export function contactText(s: ResumeSnapshot): string {
  const links = s.links.map((l) => (l.label ? `${l.label}: ${l.url}` : l.url));
  return [s.contactLine, ...links].filter(Boolean).join("  ·  ");
}
