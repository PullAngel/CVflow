/**
 * Page-length estimate for the résumé.
 *
 * The user sets a page limit per profile, but until now the only way to
 * discover an overflow was to export the PDF and look. This estimates the
 * length while editing, so a two-page CV in a one-page profile is visible
 * before it becomes a surprise.
 *
 * It is an *estimate*, and the UI must say so. Exact pagination depends on
 * the PDF engine's line breaking, which is not worth reimplementing here:
 * being reliably close is enough to prompt "trim something", which is the
 * only decision this feeds.
 *
 * Constants are derived from the exporter's own layout (A4, 44pt margins,
 * ~9.5pt body). They live here, next to the reasoning, rather than being
 * scattered as magic numbers.
 */
import type { ResumeSnapshot } from "../domain/model";
import { inlineLines } from "./format";

/*
 * Derived from the exporter's actual geometry rather than guessed:
 *   A4 is 595×842pt with 44pt margins → 507×754pt usable.
 *   Body text is ~9.5pt with 1.35 line spacing → 12.8pt per line.
 *     754 / 12.8 ≈ 58 lines per page
 *   Average glyph width in a standard sans is ≈0.48em → 4.56pt.
 *     507 / 4.56 ≈ 111 characters per line
 * Both are trimmed slightly below the theoretical maximum, because section
 * spacing and widows make real pages hold a little less than the geometry
 * suggests. Erring toward "this is longer than you think" is the safer
 * direction: warning about an overflow that fits costs a glance, while
 * missing a real one costs a two-page CV in a one-page application.
 */

/** Characters that fit on one rendered line of body text. */
const CHARS_PER_LINE = 105;
/** Body lines that fit on one page once margins and spacing are removed. */
const LINES_PER_PAGE = 54;
/** Name, headline and contact block at the top of page one. */
const HEADER_LINES = 5;
/** A section title plus its surrounding whitespace. */
const SECTION_LINES = 2.5;
/** An item title/subtitle pair plus its spacing. */
const ITEM_LINES = 2;

const wrapped = (text: string): number =>
  text.trim() === "" ? 0 : Math.ceil(text.trim().length / CHARS_PER_LINE);

export interface LengthEstimate {
  lines: number;
  /** Estimated pages, rounded up — what the user would actually print. */
  pages: number;
  /** True when the estimate exceeds the profile's configured limit. */
  overflows: boolean;
  /** How full the last allowed page is, 0–1, for a progress indicator. */
  fill: number;
}

export function estimateLength(snapshot: ResumeSnapshot, maxPages: number): LengthEstimate {
  let lines = HEADER_LINES;

  for (const section of snapshot.sections) {
    lines += SECTION_LINES;

    for (const line of inlineLines(section, " · ")) lines += wrapped(line);
    for (const item of section.items) {
      // A summary item is a bare paragraph with no title/subtitle line.
      if (item.title || item.subtitle) lines += ITEM_LINES;
      lines += wrapped(item.body);
      for (const bullet of item.bullets) {
        if (bullet.trim()) lines += wrapped(bullet);
      }
      if (item.meta.trim()) lines += wrapped(item.meta);
    }
  }

  const pages = Math.max(1, Math.ceil(lines / LINES_PER_PAGE));
  return {
    lines: Math.round(lines),
    pages,
    overflows: pages > maxPages,
    fill: Math.min(1, lines / (LINES_PER_PAGE * maxPages)),
  };
}
