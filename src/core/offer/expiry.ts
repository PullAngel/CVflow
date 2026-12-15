/**
 * Is a posting still open?
 *
 * Two places need to know: a posting the person brings (marked, never blocked:
 * they may want a CV for it anyway) and the reverse search (which shows only
 * current postings, so a closed one is dropped and counted).
 */

export const CLOSED = /(?:ya no|no) (?:acepta|recibe|admite) (?:m[aá]s )?(?:postulaciones|candidat\w*|solicitudes|cv)|ya no est[aá] disponible|(?:aviso|oferta|b[uú]squeda|convocatoria|vacante|publicaci[oó]n) (?:finalizad|vencid|cerrad|expirad|caducad|pausad|dad)[ao] de baja|(?:aviso|oferta|b[uú]squeda|convocatoria|vacante|publicaci[oó]n) (?:finalizad|vencid|cerrad|expirad|caducad|pausad)[ao]|(?:no longer|not) accepting applications|(?:job|position|posting|vacancy) (?:is |has )?(?:no longer available|expired|closed|been filled)|this job has expired/i;
const OLD_TEXT = /publicad[oa] hace (\d+) mes(?:es)?|hace m[aá]s de 30 d[ií]as|posted (\d+) months? ago|posted 30\+ days ago/i;

export type OpenStatus = "open" | "closed" | "unknown";

/** What the reader saw, tied to the start of the posting text it came with. */
export interface OfferReading {
  sig: string;
  postedAt: string;
  status: OpenStatus;
  evidence: string;
  /** What the application asks besides the résumé, in the posting's words. */
  asks: string[];
  via: string;
  title?: string;
}

export const signature = (text: string) => text.trim().slice(0, 160);

/** Whole days since YYYY-MM-DD (or YYYY-MM); null when there is no usable date. */
export function ageDays(day: string, now = Date.now()): number | null {
  const m = /^(\d{4})-(\d{1,2})(?:-(\d{1,2}))?/.exec(String(day || "").trim());
  if (!m) return null;
  const t = new Date(+m[1], +m[2] - 1, +(m[3] || 1));
  if (Number.isNaN(t.getTime())) return null;
  return Math.floor((now - t.getTime()) / 864e5);
}

export interface Expiry { level: "closed" | "old"; reason: string }

export function expiry(raw: string, reading: OfferReading | null | undefined, now = Date.now()): Expiry | null {
  const r = reading && reading.sig === signature(raw) ? reading : null;
  if (r?.status === "closed") {
    return { level: "closed", reason: r.evidence ? `El aviso dice: «${r.evidence.slice(0, 160)}».` : "El aviso figura como cerrado." };
  }
  const closed = CLOSED.exec(raw || "");
  if (closed) return { level: "closed", reason: `El texto dice «${closed[0]}».` };
  const age = r ? ageDays(r.postedAt, now) : null;
  if (age !== null && age > 30) return { level: "old", reason: `Se publicó hace ${age} días.` };
  const old = OLD_TEXT.exec(raw || "");
  if (old) return { level: "old", reason: `El texto dice «${old[0]}».` };
  return null;
}

/** A search result is shown only if it is open, dated, and not older than the filter. */
export function isCurrent(
  job: { postedAt: string; status: string; text: string }, maxAgeDays: number, now = Date.now(),
): boolean {
  if (job.status === "closed" || CLOSED.test(job.text)) return false;
  const age = ageDays(job.postedAt, now);
  // A date a couple of days ahead is a time-zone slip, not a future posting.
  return age !== null && age <= maxAgeDays && age >= -2;
}

export function postedLabel(job: { postedAt: string; status: string }, now = Date.now()): string {
  const age = ageDays(job.postedAt, now);
  if (age === null) return job.status === "open" ? "Abierta según el aviso" : "";
  const when = age <= 0 ? "Publicada hoy" : age === 1 ? "Publicada ayer" : `Publicada hace ${age} días`;
  return job.status === "open" ? `${when} · sigue abierta` : when;
}

export const hiddenLabel = (n: number): string => n === 1
  ? "Oculté 1 aviso vencido, más viejo que tu filtro o sin fecha de publicación."
  : `Oculté ${n} avisos vencidos, más viejos que tu filtro o sin fecha de publicación.`;
