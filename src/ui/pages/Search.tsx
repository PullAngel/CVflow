import { useMemo } from "react";
import { useApp } from "../../state/store";
import { distinctAngles, pickAngles, searchAngles, searchTerms } from "../../core/search/reverseSearch";
import { engineLinks, NORMAL_SEARCHES, SEARCH_SOURCES, searchBatches } from "../../core/search/sources";
import { filtersLine, LEVELS, MAX_AGES } from "../../core/search/filters";
import { hiddenLabel, postedLabel } from "../../core/offer/expiry";
import { refusedSite } from "../../core/offer/platforms";

/** Reverse search: find postings that fit the CVs already built. */
export function SearchPage({ onAdapt }: { onAdapt: () => void }) {
  const base = useApp((s) => s.base);
  const profiles = useApp((s) => s.profiles);
  const search = useApp((s) => s.search);
  const runSearch = useApp((s) => s.runSearch);
  const cancelSearch = useApp((s) => s.cancelSearch);
  const adaptToFound = useApp((s) => s.adaptToFound);

  // Shown before searching so the person sees exactly what leaves the device.
  const filters = useApp((s) => s.searchFilters);
  const setFilters = useApp((s) => s.setSearchFilters);
  const angles = useMemo(
    () => pickAngles(distinctAngles(searchAngles(base, profiles)), filters),
    [base, profiles, filters],
  );
  const canSearch = angles.length > 0 || filters.keywords.trim() !== "";
  const chosen = searchBatches(filters.sources, filters.deep);
  const links = engineLinks(searchTerms(angles, filters), filters.location);
  const toggle = <K extends "profileIds" | "modes" | "sources">(key: K, value: (typeof filters)[K][number]) => {
    const list = filters[key] as string[];
    setFilters({ [key]: list.includes(value) ? list.filter((x) => x !== value) : [...list, value] } as never);
  };

  return (
    <div>
      <h1>Buscar ofertas</h1>
      <p className="muted small">
        En vez de pegar un aviso, Claude busca en la web ofertas que encajen con tus CV. Después eliges una
        y adaptas el CV más parecido a ese puesto.
      </p>

      <div className="card">
        <h2>Qué buscar</h2>
        <div className="stack">
          {profiles.length > 0 && (
            <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
              <legend className="small">Buscar según estos perfiles (si no marcas ninguno, se usan todos)</legend>
              <div className="row" style={{ flexWrap: "wrap" }}>
                {profiles.map((p) => (
                  <label key={p.id} className="row small" style={{ cursor: "pointer" }}>
                    <input type="checkbox" style={{ width: "auto" }} checked={filters.profileIds.includes(p.id)} onChange={() => toggle("profileIds", p.id)} />
                    {p.name || "(sin nombre)"}
                  </label>
                ))}
              </div>
            </fieldset>
          )}
          <label className="field">
            <span>Palabras clave (opcional)</span>
            <input value={filters.keywords} placeholder="Ej.: QA automation, Cypress, ciberseguridad" onChange={(e) => setFilters({ keywords: e.target.value })} />
          </label>
          <div className="row">
            <label className="field" style={{ flex: "1 1 180px" }}>
              <span>Ubicación</span>
              <input value={filters.location} placeholder="Ej.: Buenos Aires, Argentina" onChange={(e) => setFilters({ location: e.target.value })} />
            </label>
            <label className="field" style={{ flex: "1 1 140px" }}>
              <span>Nivel</span>
              <select value={filters.level} onChange={(e) => setFilters({ level: e.target.value })}>
                {LEVELS.map((l) => <option key={l} value={l}>{l || "Cualquiera"}</option>)}
              </select>
            </label>
            <label className="field" style={{ flex: "1 1 140px" }}>
              <span>Publicadas hace</span>
              <select value={String(filters.maxAge)} onChange={(e) => setFilters({ maxAge: Number(e.target.value) })}>
                {MAX_AGES.map(([n, l]) => <option key={n} value={String(n)}>{l}</option>)}
              </select>
            </label>
          </div>
          <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
            <legend className="small">Modalidad (si no marcas ninguna, se usa la de tus preferencias)</legend>
            <div className="row" style={{ flexWrap: "wrap" }}>
              {([["remote", "Remoto"], ["hybrid", "Híbrido"], ["onsite", "Presencial"]] as const).map(([k, l]) => (
                <label key={k} className="row small" style={{ cursor: "pointer" }}>
                  <input type="checkbox" style={{ width: "auto" }} checked={filters.modes.includes(k)} onChange={() => toggle("modes", k)} />
                  {l}
                </label>
              ))}
            </div>
          </fieldset>
          <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
            <legend className="small">Dónde buscar (si no marcas ninguno, en todos)</legend>
            <div className="row" style={{ flexWrap: "wrap" }}>
              {SEARCH_SOURCES.map((src) => (
                <label key={src.id} className="row small" style={{ cursor: "pointer" }}>
                  <input type="checkbox" style={{ width: "auto" }} checked={filters.sources.includes(src.id)} onChange={() => toggle("sources", src.id)} />
                  {src.label}
                </label>
              ))}
            </div>
            <p className="muted small">
              Sin búsqueda profunda, los grupos que marques se reparten en {NORMAL_SEARCHES} búsquedas como máximo.
            </p>
          </fieldset>
          <label className="row small" style={{ cursor: "pointer", alignItems: "flex-start" }}>
            <input type="checkbox" style={{ width: "auto", marginTop: 3 }} checked={filters.deep} onChange={() => setFilters({ deep: !filters.deep })} />
            <span>
              <b>Búsqueda profunda optimizada</b>
              <br />
              <span className="warning">
                Gasta más uso de tu plan: hace una búsqueda aparte por cada grupo (hasta 4 en vez de 2). Encuentra más avisos, pero tarda más.
              </span>
            </span>
          </label>
        </div>
      </div>

      <div className="card">
        <h2>Qué se envía a la búsqueda</h2>
        {filtersLine(filters) && <p className="small">{filtersLine(filters)}</p>}
        {angles.length === 0 ? (
          <p className="muted small">
            {filters.keywords.trim()
              ? "La búsqueda usa solo tus palabras clave."
              : profiles.length ? "Elige al menos un perfil o escribe palabras clave." : "Crea un perfil en Mi perfil › Perfiles y CV, o escribe palabras clave."}
          </p>
        ) : (
          <ul>
            {angles.map((a) => (
              <li key={a.profileId} className="small">
                <b>{a.title || "(sin título)"}</b> · nivel {a.seniority} · {a.skills.join(", ") || "sin habilidades"}
              </li>
            ))}
          </ul>
        )}
        <p className="muted small">
          Solo rol, habilidades y nivel, más lo que escribas arriba (palabras clave, ubicación). No salen tu nombre, contacto, empresas ni estudios. Usa Sonnet y la
          búsqueda web, que gastan más de tu plan que el resto de la app: {chosen.length === 1 ? "1 búsqueda" : `${chosen.length} búsquedas`} ({chosen.map((c) => c.label).join(" · ")}).
        </p>
        {search.busy ? (
          <div className="row">
            <div className="spinner" />
            <span className="muted">Buscando y comparando…</span>
            <button className="btn ghost" onClick={cancelSearch}>Cancelar</button>
          </div>
        ) : (
          <button className="btn primary" disabled={!canSearch} onClick={() => void runSearch()}>
            {search.at ? "Buscar de nuevo" : "Buscar ofertas"}
          </button>
        )}
        {search.error && <p className="error" role="alert">{search.error}</p>}
        {!search.busy && search.failed?.length > 0 && (
          <p className="warning small" role="note">
            No respondió: {search.failed.join(", ")}. Lo demás sí se buscó; puedes buscar de nuevo solo ahí.
          </p>
        )}
        {links.length > 0 && (
          <p className="muted small">
            La misma búsqueda en tu navegador (la app no puede consultar Google ni DuckDuckGo directamente):{" "}
            {links.map((l, i) => (
              <span key={l.label}>{i > 0 && " · "}<a href={l.url} target="_blank" rel="noreferrer">{l.label}</a></span>
            ))}
          </p>
        )}
      </div>

      {search.at > 0 && !search.busy && search.jobs.length === 0 && !search.error && (
        <div className="card"><p className="muted">La búsqueda no devolvió avisos vigentes que se puedan comprobar. Prueba de nuevo, afloja los filtros o pega uno a mano.</p></div>
      )}

      {search.jobs.map((job) => {
        // LinkedIn, Indeed and the like do not open from the link: say so here,
        // before the person picks one and finds out in Adaptar.
        const closedSite = refusedSite(job.url);
        return (
        <div key={job.url} className="card">
          <div className="spread">
            <b>{job.title}</b>
            {job.score !== null && <span className="chip">{job.score}% con «{job.bestProfileName}»</span>}
          </div>
          {(job.company || job.source) && (
            <div className="muted small">{[job.company, job.source && `visto en ${job.source}`].filter(Boolean).join(" · ")}</div>
          )}
          {postedLabel(job) && <div className="muted small">{postedLabel(job)}</div>}
          {job.summary && <p className="small">{job.summary}</p>}
          <div className="row">
            <button className="btn" onClick={() => void adaptToFound(job).then(onAdapt)}>Adaptar mi CV a esta</button>
            {job.url.startsWith("https://") && (
              <a href={job.url} target="_blank" rel="noreferrer">{closedSite ? `Ver en ${closedSite.site}` : "Ver el aviso"}</a>
            )}
            {(job.alsoAt ?? []).filter((a) => a.url.startsWith("https://")).map((a) => (
              <a key={a.url} href={a.url} target="_blank" rel="noreferrer" className="small">También en {a.source}</a>
            ))}
          </div>
          {closedSite && (
            <p className="muted small">{closedSite.site} no deja leer el aviso con el link: ábrelo, copia el texto y pégalo en Adaptar, o sube una captura.</p>
          )}
        </div>
        );
      })}
      {search.jobs.length > 0 && (
        <p className="muted small">
          Solo aparecen avisos vigentes cuyo enlace devolvió la búsqueda. Es un resumen: al adaptar, trae el texto
          completo: pégalo o sube una captura.
        </p>
      )}
      {search.at > 0 && !search.busy && search.hidden > 0 && <p className="muted small">{hiddenLabel(search.hidden)}</p>}
    </div>
  );
}
