import type { SearchSourceId } from "./sources";

/** What the person narrows a search to. Kept apart from the profiles: it changes every time. */
export interface SearchFilters {
  /** Profiles to search by; none ticked means all of them. */
  profileIds: string[];
  keywords: string;
  location: string;
  modes: ("remote" | "hybrid" | "onsite")[];
  level: string;
  /** Oldest posting shown, in days. */
  maxAge: number;
  /** Where to look; none ticked means everywhere. */
  sources: SearchSourceId[];
  /** One search per group instead of sharing them among two: finds more, spends more of the plan. */
  deep: boolean;
}

export const DEFAULT_FILTERS: SearchFilters = { profileIds: [], keywords: "", location: "", modes: [], level: "", maxAge: 30, sources: [], deep: false };

const SOURCE_IDS: SearchSourceId[] = ["linkedin", "portales", "internacionales", "web"];

export const LEVELS = ["", "Trainee", "Junior", "Semi senior", "Senior", "Líder o gerente"];
export const MAX_AGES: [number, string][] = [[7, "Hasta 7 días"], [15, "Hasta 15 días"], [30, "Hasta 30 días"]];

/** Stored filters come from disk: anything unexpected falls back to the default. */
export function readFilters(stored: unknown): SearchFilters {
  if (!stored || typeof stored !== "object") return { ...DEFAULT_FILTERS };
  const s = stored as Partial<SearchFilters>;
  const text = (v: unknown) => (typeof v === "string" ? v : "");
  return {
    profileIds: Array.isArray(s.profileIds) ? s.profileIds.filter((x): x is string => typeof x === "string") : [],
    keywords: text(s.keywords),
    location: text(s.location),
    modes: Array.isArray(s.modes) ? s.modes.filter((m): m is SearchFilters["modes"][number] => m === "remote" || m === "hybrid" || m === "onsite") : [],
    level: LEVELS.includes(text(s.level)) ? text(s.level) : "",
    maxAge: MAX_AGES.some(([n]) => n === s.maxAge) ? (s.maxAge as number) : DEFAULT_FILTERS.maxAge,
    sources: Array.isArray(s.sources) ? s.sources.filter((x): x is SearchSourceId => SOURCE_IDS.includes(x as SearchSourceId)) : [],
    deep: s.deep === true,
  };
}

export function filtersLine(f: SearchFilters): string {
  const mode = { remote: "remoto", hybrid: "híbrido", onsite: "presencial" } as const;
  const parts: string[] = [];
  if (f.keywords.trim()) parts.push(`palabras clave: ${f.keywords.trim()}`);
  if (f.location.trim()) parts.push(`ubicación: ${f.location.trim()}`);
  if (f.modes.length) parts.push(`modalidad: ${f.modes.map((m) => mode[m]).join(" o ")}`);
  if (f.level) parts.push(`nivel: ${f.level}`);
  parts.push(`publicadas hace hasta ${f.maxAge} días`);
  return parts.length > 1 || f.maxAge !== 30 ? `Filtros: ${parts.join(" · ")}.` : "";
}
