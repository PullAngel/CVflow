/**
 * Where a search looks. Each group is one web search of its own, so a portal
 * that answers badly cannot crowd out the others, and the person can leave a
 * group out to spend less of their plan.
 *
 * Google and DuckDuckGo cannot be queried from here: the only search the app
 * has is the one Claude runs, and the page cannot open other sites. So the
 * "web" group asks Claude for what those engines would find (companies' own
 * career pages and their application systems), and `engineLinks` gives the
 * person the same search ready to open in their own browser.
 */
export type SearchSourceId = "linkedin" | "portales" | "internacionales" | "web";

export interface SearchSource {
  id: SearchSourceId;
  label: string;
  /** What the search is told to look at, in Spanish, for the prompt. */
  where: string;
}

export const SEARCH_SOURCES: readonly SearchSource[] = [
  {
    id: "linkedin", label: "LinkedIn Empleos",
    where: "Busca SOLO en LinkedIn Empleos (linkedin.com/jobs). Usa consultas como site:linkedin.com/jobs seguidas del puesto.",
  },
  {
    id: "portales", label: "Bumeran, ZonaJobs y Computrabajo",
    where: "Busca SOLO en portales de empleo de Argentina y Latinoamérica: Bumeran (bumeran.com.ar), ZonaJobs (zonajobs.com.ar) y Computrabajo (ar.computrabajo.com). Usa consultas con site: para cada uno.",
  },
  {
    id: "internacionales", label: "Indeed, Glassdoor y GetOnBrd",
    where: "Busca SOLO en Indeed (indeed.com y sus versiones por país), Glassdoor (glassdoor.com) y GetOnBrd (getonbrd.com). Usa consultas con site: para cada uno.",
  },
  {
    id: "web", label: "Web general (lo que encontrarían Google o DuckDuckGo)",
    where: "Busca como lo harías en Google o DuckDuckGo, fuera de LinkedIn y de los portales de empleo: páginas de empleo de las propias empresas y sus sistemas de postulación (Lever, Greenhouse, Workable, Teamtailor, Breezy, SmartRecruiters).",
  },
];

/** None ticked means all of them. */
export function pickSources(ids: readonly SearchSourceId[]): SearchSource[] {
  return ids.length ? SEARCH_SOURCES.filter((s) => ids.includes(s.id)) : [...SEARCH_SOURCES];
}

/** One web search, over one group of sites or several. */
export interface SearchBatch {
  ids: SearchSourceId[];
  label: string;
  where: string;
}

/** Searches a normal run makes at most. Each one runs on Sonnet with web search, the costliest call in the app. */
export const NORMAL_SEARCHES = 2;

/**
 * The searches a run makes. A deep search keeps one search per group, which
 * finds more because each search looks at fewer sites. A normal one shares the
 * same groups among at most two searches: the same places for half the plan.
 */
export function searchBatches(ids: readonly SearchSourceId[], deep: boolean): SearchBatch[] {
  const groups = pickSources(ids);
  if (deep || groups.length <= NORMAL_SEARCHES) return groups.map((g) => ({ ids: [g.id], label: g.label, where: g.where }));
  const size = Math.ceil(groups.length / NORMAL_SEARCHES);
  const batches: SearchBatch[] = [];
  for (let i = 0; i < groups.length; i += size) {
    const part = groups.slice(i, i + size);
    batches.push({
      ids: part.map((g) => g.id),
      label: part.map((g) => g.label).join(" + "),
      // Each group's text says "only here"; together they would contradict each other.
      where: `Esta búsqueda cubre ${part.length} grupos de sitios. Reparte tus consultas entre todos y devuelve avisos de cada uno, sin salir de ellos:\n${part
        .map((g, n) => `  ${n + 1}) ${g.where.replace(/SOLO /g, "")}`).join("\n")}`,
    });
  }
  return batches;
}

const SITE_NAMES: [RegExp, string][] = [
  [/(^|\.)linkedin\.com$/, "LinkedIn"],
  [/(^|\.)bumeran\.com(\.[a-z]+)?$/, "Bumeran"],
  [/(^|\.)zonajobs\.com(\.[a-z]+)?$/, "ZonaJobs"],
  [/(^|\.)computrabajo\.com(\.[a-z]+)?$/, "Computrabajo"],
  [/(^|\.)indeed\.com(\.[a-z]+)?$/, "Indeed"],
  [/(^|\.)glassdoor\.[a-z.]+$/, "Glassdoor"],
  [/(^|\.)getonbrd\.com$|(^|\.)getonbrd\.cl$/, "GetOnBrd"],
  [/(^|\.)lever\.co$/, "Lever"],
  [/(^|\.)greenhouse\.io$/, "Greenhouse"],
  [/(^|\.)workable\.com$/, "Workable"],
];

/** The site a posting was seen on, by name when it is a known one. */
export function siteName(url: string): string {
  try {
    const host = new URL(url).hostname.toLowerCase().replace(/^www\./, "");
    return SITE_NAMES.find(([re]) => re.test(host))?.[1] ?? host;
  } catch {
    return "";
  }
}

/**
 * The same search, for the person to open in their own browser. It carries
 * only what the AI search already gets (role, skills, keywords, place).
 */
export function engineLinks(terms: string, location: string): { label: string; url: string }[] {
  const q = terms.replace(/\s+/g, " ").trim();
  if (!q) return [];
  const place = location.trim();
  const full = [q, "empleo", place].filter(Boolean).join(" ");
  const e = encodeURIComponent;
  return [
    { label: "Google", url: `https://www.google.com/search?q=${e(full)}` },
    { label: "DuckDuckGo", url: `https://duckduckgo.com/?q=${e(full)}` },
    { label: "LinkedIn Empleos", url: `https://www.linkedin.com/jobs/search/?keywords=${e(q)}${place ? `&location=${e(place)}` : ""}` },
    { label: "Indeed", url: `https://www.indeed.com/jobs?q=${e(q)}${place ? `&l=${e(place)}` : ""}` },
  ];
}
