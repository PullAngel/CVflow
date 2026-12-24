import { useApp } from "../../state/store";
import { ask } from "../dialog";
import { Field, ListField, splitList } from "./shared";
import { triage } from "../../core/triage/triage";
import { languageOf } from "../../core/match/posting";
import type { Row } from "../../core/match/matrix";
import { id, type Preferences } from "../../core/domain/model";

const MODES = [["remote", "Remoto"], ["hybrid", "Híbrido"], ["onsite", "Presencial"]] as const;
const LEVELS = [["junior", "Junior"], ["semi", "Semi senior"], ["senior", "Senior"], ["lead", "Lead"]] as const;

/** What the person will not accept, checked against every posting. */
export function LimitsEditor() {
  const kit = useApp((s) => s.kit);
  const setKit = useApp((s) => s.setKit);
  const prefs = kit.preferences;
  const save = (patch: Partial<Preferences>) => void setKit({ ...kit, preferences: { ...prefs, ...patch } });

  const checks = <T extends string>(
    label: string, options: readonly (readonly [T, string])[], chosen: T[], onChange: (next: T[]) => void,
  ) => (
    <div className="row" role="group" aria-label={label} style={{ marginBottom: 8 }}>
      <b className="small">{label}:</b>
      {options.map(([value, name]) => (
        <label key={value} className="row" style={{ cursor: "pointer" }}>
          <input type="checkbox" style={{ width: "auto" }} checked={chosen.includes(value)}
            onChange={(e) => onChange(e.target.checked ? [...chosen, value] : chosen.filter((v) => v !== value))} /> {name}
        </label>
      ))}
    </div>
  );

  return (
    <details className="section">
      <summary>Mis límites</summary>
      <div className="inner">
        <p className="muted small">Al pegar un aviso te marco lo que no los cumple. Lo que dejes vacío no limita.</p>
        {checks("Modalidad que aceptas", MODES, prefs.modes, (modes) => save({ modes }))}
        {checks("Nivel que aceptas", LEVELS, prefs.seniority, (seniority) => save({ seniority }))}
        <div className="row">
          <div style={{ flex: 2 }}><Field label="Sueldo mínimo mensual" value={prefs.minSalary.amount}
            onChange={(amount) => save({ minSalary: { ...prefs.minSalary, amount } })} /></div>
          <label className="field" style={{ flex: 1 }}>
            <span>Moneda</span>
            <select value={prefs.minSalary.currency}
              onChange={(e) => save({ minSalary: { ...prefs.minSalary, currency: e.target.value === "USD" ? "USD" : "ARS" } })}>
              <option value="ARS">ARS</option>
              <option value="USD">USD</option>
            </select>
          </label>
        </div>
        <ListField label="Tecnologías que no quieres (separadas por coma)" initial={prefs.excludedTech}
          format={(list) => list.join(", ")} parse={splitList(",")} onChange={(excludedTech) => save({ excludedTech })} />
        <ListField label="Empresas a evitar (separadas por coma)" initial={prefs.excludedCompanies}
          format={(list) => list.join(", ")} parse={splitList(",")} onChange={(excludedCompanies) => save({ excludedCompanies })} />
      </div>
    </details>
  );
}

/** The quick verdict under the pasted posting, plus keep or drop it. */
export function TriageCard() {
  const job = useApp((s) => s.session.job);
  const base = useApp((s) => s.base);
  const profile = useApp((s) => s.profiles.find((p) => p.id === s.selectedProfileId));
  const kit = useApp((s) => s.kit);
  const setKit = useApp((s) => s.setKit);
  const resetSession = useApp((s) => s.resetSession);
  if (!profile || job.rawText.trim().length < 40) return null;

  const { rows, gates, count, fit, limits, signals } = triage({
    text: job.rawText, company: job.company, base, profile, preferences: kit.preferences, kit,
  });
  const postingLanguage = languageOf(job.rawText);
  const list = (verdict: Row["verdict"]) => rows.filter((r) => r.req.area === "habilidad" && r.verdict === verdict);
  const named = (r: Row) => `${r.req.term}${r.req.kind === "deseable" ? " (deseable)" : r.req.kind === "excluyente" ? " (excluyente)" : ""}`;
  const keep = async () => {
    const { rawText, company, url } = job;
    await setKit({ ...kit, postings: [{ id: id(), rawText, company, url, savedAt: Date.now() }, ...kit.postings] });
    await resetSession();
  };

  return (
    <div className="card" aria-live="polite">
      <h2>¿Vale la pena?</h2>
      {postingLanguage && postingLanguage !== profile.rules.language && (
        <div className="warning">
          El aviso está en {postingLanguage === "en" ? "inglés" : "español"} y este perfil hace el CV en {profile.rules.language === "en" ? "inglés" : "español"}.
          {postingLanguage === "en" ? " Si te lo piden en inglés, usa la versión en inglés de tu perfil antes de adaptar." : " Elige un perfil en español antes de adaptar."}
        </div>
      )}
      {(limits.length > 0 || gates.length > 0) && (
        <div className="warning" role="note">
          <b>Puede dejarte afuera antes de que lean tu CV</b>
          <ul style={{ margin: "4px 0 0", paddingLeft: 18 }}>
            {limits.map((l) => <li key={l}>{l}</li>)}
            {gates.map((g) => (
              <li key={g.req.id}>
                {g.verdict === "preguntar" ? "Confírmalo tú: " : "No lo cumples: "}<b>{g.req.term}</b>
                {g.req.kind === "excluyente" ? " (excluyente)" : g.req.kind === "deseable" ? " (deseable)" : ""}. {g.note}
              </li>
            ))}
          </ul>
        </div>
      )}
      {count.must.total + count.nice.total + count.named.total === 0
        ? <p className="muted small">No reconocí requisitos en el texto.</p>
        : (
          <p>
            {[
              count.must.total ? <span key="m"><b>{count.must.ok} de {count.must.total}</b> obligatorios{count.must.ask ? ` (${count.must.ask} por confirmar)` : ""}</span> : null,
              count.nice.total ? <span key="n"><b>{count.nice.ok} de {count.nice.total}</b> deseables</span> : null,
              count.named.total ? <span key="t"><b>{count.named.ok} de {count.named.total}</b> nombrados en las tareas, sin decir si los exige</span> : null,
            ].filter(Boolean).map((x, i) => <span key={i}>{i ? " · " : ""}{x}</span>)}
          </p>
        )}
      {list("cumple").length > 0 && (
        <details className="small" open>
          <summary><b>Lo tienes ({list("cumple").length})</b></summary>
          <ul style={{ margin: "4px 0 8px", paddingLeft: 18 }}>
            {list("cumple").map((r) => <li key={r.req.id}>{named(r)}{r.proof && r.proof.text !== r.req.term && <span className="muted">: {r.proof.text}</span>}</li>)}
          </ul>
        </details>
      )}
      {fit.hidden.length > 0 && (
        <p className="small"><b>Lo tienes, pero no sale en el CV de este perfil:</b> {fit.hidden.join(", ")}</p>
      )}
      {list("no cumple").length > 0 && <p className="small"><b>No está en tu experiencia:</b> {list("no cumple").map(named).join(", ")}</p>}
      {fit.unread.length > 0 && (
        <p className="small muted">También pide, y no se prueba con una palabra: {fit.unread.join("; ")}</p>
      )}
      {signals.length > 0 && (
        <p className="small"><b>Ojo, puede ser un aviso poco serio:</b> {signals.join(" ")}</p>
      )}
      <p className="muted small">Hecho en tu dispositivo, sin IA. Puede leer mal una frase rara: lee el aviso igual.</p>
      <div className="row">
        <button className="btn" onClick={() => void keep()}>Guardar para después</button>
        <button className="btn ghost" onClick={() => void resetSession()}>Descartar</button>
      </div>
    </div>
  );
}

export function SavedPostings() {
  const kit = useApp((s) => s.kit);
  const setKit = useApp((s) => s.setKit);
  const updateSessionJob = useApp((s) => s.updateSessionJob);
  if (!kit.postings.length) return null;
  const age = (savedAt: number) => {
    const days = Math.floor((Date.now() - savedAt) / 86_400_000);
    return days === 0 ? "hoy" : days === 1 ? "ayer" : `hace ${days} días`;
  };
  return (
    <details className="section">
      <summary>Avisos guardados ({kit.postings.length})</summary>
      <div className="inner">
        {kit.postings.map((p) => (
          <div key={p.id} className="spread" style={{ marginBottom: 8 }}>
            <span>
              <b className="small">{p.rawText.trim().split("\n")[0].slice(0, 70)}</b><br />
              <span className="muted small">{[p.company, age(p.savedAt)].filter(Boolean).join(" · ")}</span>
            </span>
            <span className="row">
              <button className="btn" onClick={() => updateSessionJob({ rawText: p.rawText, company: p.company, url: p.url })}>Abrir</button>
              <button className="btn ghost" onClick={() => {
                void ask("¿Borrar este aviso guardado?").then((ok) => {
                  if (ok) void setKit({ ...kit, postings: kit.postings.filter((x) => x.id !== p.id) });
                });
              }}>Borrar</button>
            </span>
          </div>
        ))}
      </div>
    </details>
  );
}
