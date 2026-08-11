/**
 * Date presentation for the résumé.
 *
 * Dates are stored as ISO-ish strings ("2023-10", "2022") because that
 * sorts correctly and never depends on a locale. But an ISO string in a
 * printed CV looks like a database dump, so it is formatted for the
 * profile's language on the way out.
 *
 * Why an explicit month table instead of Intl.DateTimeFormat
 * ─────────────────────────────────────────────────────────
 * Intl is the obvious choice and it is wrong here. Abbreviated month names
 * differ between ICU versions and platforms — Spanish September renders as
 * "sept" or "sep" depending on the runtime — so the exported PDF would
 * differ between the user's phone and their laptop, and golden-file tests
 * would be flaky for reasons unrelated to the code. Twenty-four strings
 * bought determinism across every environment, forever.
 */

const MONTHS: Record<"es" | "en", readonly string[]> = {
  es: ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"],
  en: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
};

const PRESENT: Record<"es" | "en", string> = { es: "Actualidad", en: "Present" };

/**
 * "2023-10" → "Oct 2023" · "2022" → "2022" · "" → ""
 * Anything unrecognised is returned untouched: a user who typed
 * "verano 2021" should see exactly that, not a mangled guess.
 */
export function formatMonthYear(value: string, lang: "es" | "en"): string {
  const raw = value.trim();
  if (!raw) return "";

  const full = /^(\d{4})-(\d{1,2})(?:-\d{1,2})?$/.exec(raw);
  if (full) {
    const year = full[1];
    const monthIndex = Number(full[2]) - 1;
    const month = MONTHS[lang][monthIndex];
    return month ? `${month} ${year}` : year;
  }
  return raw;
}

/** A start–end period, with an open end rendered as "Actualidad"/"Present". */
export function formatPeriod(start: string, end: string | null, lang: "es" | "en"): string {
  const from = formatMonthYear(start, lang);
  const to = end === null || end.trim() === "" ? PRESENT[lang] : formatMonthYear(end, lang);
  if (!from) return to === PRESENT[lang] ? "" : to;
  // A course or degree that starts and ends in the same period should read
  // "2022", not "2022 – 2022".
  if (from === to) return from;
  return `${from} – ${to}`;
}
