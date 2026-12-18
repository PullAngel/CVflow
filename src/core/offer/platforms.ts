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

/**
 * Tested on 2026-12-18 with TinyFish fetch_content (format "html", the same
 * call the artifact makes): 62 links of real postings for ten kinds of job,
 * each answer passed through this code (bodyFromResult, looksBlocked,
 * htmlToText). A site is here when its live postings came back whole.
 */
export const CONFIRMED_SITES: JobSite[] = [
  { domain: "bumeran.com.ar", name: "Bumeran", tested: "2026-12-18: 8 de 10 completos; 1 sin descripción (se avisa) y 1 borrado que mandó a /404 (se detecta)." },
  { domain: "zonajobs.com.ar", name: "ZonaJobs", tested: "2026-12-18: 4 de 5 completos; el de vigilador vino sin descripción (se avisa)." },
  { domain: "ar.computrabajo.com", name: "Computrabajo Argentina", tested: "2026-12-18: 6 de 6 completos. Ojo: computrabajo.com.ar (sin «ar.» delante) manda al listado." },
  { domain: "getonbrd.com", name: "Get on Board", tested: "2026-12-18: 5 de 5 completos." },
  { domain: "jobs.lever.co", name: "Lever", tested: "2026-12-18: 1 completo y 1 bloqueado de 2." },
  { domain: "myworkdayjobs.com", name: "Workday", tested: "2026-12-18: 1 completo y 1 cerrado de 2." },
  { domain: "dametrabajo.com", name: "DameTrabajo", tested: "2026-12-18: 3 de 3 completos, con fecha de vigencia." },
];

/**
 * Tested and left out, with what they answered. Partial ones (Greenhouse 1 of
 * 7, the rest 404; Jooble 1 of 3; Talent.com behind a country notice) are not
 * listed: they fall under "not among the tested sites" until tested again.
 */
export const REFUSED_SITES: { domain: string; name: string; why: string; site: string }[] = [
  { domain: "linkedin.com", name: "LinkedIn", why: "casi nunca deja leer sus avisos al lector de páginas (lo bloquea, frena los pedidos o muestra solo el título)", site: "LinkedIn" },
  { domain: "indeed.com", name: "Indeed", why: "rechaza al lector de páginas", site: "Indeed" },
  { domain: "glassdoor.com", name: "Glassdoor", why: "muestra solo el menú y un pedido de iniciar sesión", site: "Glassdoor" },
  { domain: "glassdoor.com.ar", name: "Glassdoor", why: "muestra solo el menú y un pedido de iniciar sesión", site: "Glassdoor" },
  { domain: "computrabajo.com.ar", name: "Ese link de Computrabajo", why: "manda al listado de búsqueda y no al aviso (los que abren bien empiezan con ar.computrabajo.com)", site: "Computrabajo" },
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

/**
 * The left-out site a link belongs to, or null. Search uses it to label such
 * results «Ver en LinkedIn», so nobody expects them to open from the link.
 */
export function refusedSite(url: string): (typeof REFUSED_SITES)[number] | null {
  const host = hostOf(url);
  return host ? REFUSED_SITES.find((s) => matches(host, s.domain)) ?? null : null;
}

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
