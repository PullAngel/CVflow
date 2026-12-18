/**
 * Job sites whose links CVFlow tries to open, and only those.
 *
 * Why a closed list: reading a posting from its link works only where the
 * page reader (the person's TinyFish connector) really gets the posting.
 * LinkedIn and Indeed answer it with a block or an error, and a link that
 * fails after a long wait is worse than being told at once to paste the text
 * or upload a screenshot. So a site enters this list only after a real test
 * by that same route, with the date and what came back.
 *
 * To add or remove a site, edit CONFIRMED_SITES. Nothing else depends on the
 * names here.
 */

export interface JobSite {
  /** Host, without "www.". Subdomains of it count as the same site. */
  domain: string;
  /** Name shown to the person. */
  name: string;
  /** When it was tested, and what came back (for whoever revises the list). */
  tested: string;
}

/** Tested on 2026-12-18 with TinyFish fetch_content, the reader the artifact uses. */
export const CONFIRMED_SITES: JobSite[] = [
  { domain: "zonajobs.com.ar", name: "ZonaJobs", tested: "2026-12-18: 2 de 2 avisos completos (descripción, requisitos, beneficios)." },
  { domain: "bumeran.com.ar", name: "Bumeran", tested: "2026-12-18: 2 de 3 completos; 1 llegó sin la descripción del puesto (se avisa y se pide texto o captura)." },
  { domain: "ar.computrabajo.com", name: "Computrabajo Argentina", tested: "2026-12-18: 2 de 2 completos." },
  { domain: "getonbrd.com", name: "Get on Board", tested: "2026-12-18: 2 de 2 completos." },
  { domain: "careerit.knauf.com", name: "Knauf IT (empleos de Knauf)", tested: "2026-12-18: 1 aviso vigente completo; uno vencido respondió que ya no existe." },
];

/** Sites tested that do not let the reader in, with what they answered. */
export const REFUSED_SITES: { domain: string; name: string; why: string }[] = [
  { domain: "linkedin.com", name: "LinkedIn", why: "bloquea al lector de páginas y muestra el aviso completo solo con la sesión iniciada" },
  { domain: "indeed.com", name: "Indeed", why: "rechaza al lector de páginas" },
];

const hostOf = (url: string): string => {
  try {
    const u = new URL(String(url).trim());
    return /^https?:$/.test(u.protocol) ? u.hostname.toLowerCase().replace(/^www\./, "") : "";
  } catch {
    return "";
  }
};
const matches = (host: string, domain: string) => host === domain || host.endsWith("." + domain);

/** The confirmed site a link belongs to, or null. */
export function confirmedSite(url: string, sites: JobSite[] = CONFIRMED_SITES): JobSite | null {
  const host = hostOf(url);
  return host ? sites.find((s) => matches(host, s.domain)) ?? null : null;
}

/** "ZonaJobs, Bumeran y Get on Board". */
export function siteNames(sites: { name: string }[] = CONFIRMED_SITES): string {
  const n = sites.map((s) => s.name);
  return n.length <= 1 ? n.join("") : `${n.slice(0, -1).join(", ")} y ${n[n.length - 1]}`;
}

/**
 * Why a link will not be opened, in plain words, or "" when it will. The way
 * out is always the same: paste the text or upload a screenshot.
 */
export function linkRefusal(url: string, sites: JobSite[] = CONFIRMED_SITES): string {
  const host = hostOf(url);
  if (!host) return "";
  if (sites.some((s) => matches(host, s.domain))) return "";
  const known = REFUSED_SITES.find((s) => matches(host, s.domain));
  const way = "Copia el texto del aviso y pégalo, o sube una captura.";
  if (known) return `${known.name} ${known.why}, así que no intento abrir el link. ${way}`;
  if (!sites.length) return `Todavía no hay portales confirmados para leer con el link. ${way}`;
  return `Ese sitio (${host}) no está entre los portales que probé (${siteNames(sites)}), así que no intento abrirlo. ${way}`;
}
