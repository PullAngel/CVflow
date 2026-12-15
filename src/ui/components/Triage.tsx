import { useApp } from "../../state/store";
import { ask } from "../dialog";
import { Field, ListField, splitList } from "./shared";
import { triage } from "../../core/triage/triage";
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

  const { fit, limits, signals } = triage({
    text: job.rawText, company: job.company, base, profile, preferences: kit.preferences,
  });
  const keep = async () => {
    const { rawText, company, url } = job;
    await setKit({ ...kit, postings: [{ id: id(), rawText, company, url, savedAt: Date.now() }, ...kit.postings] });
    await resetSession();
  };

  return (
    <div className="card" aria-live="polite">
      <h2>¿Vale la pena?</h2>
      {limits.map((l) => <div key={l} className="warning">{l}</div>)}
      {fit.score === null
        ? <p className="muted small">No reconocí requisitos en el texto, así que no hay puntaje.</p>
        : <p><b>{fit.score}%</b> de lo que reconocí en el aviso está en tu experiencia.</p>}
      {fit.have.length > 0 && <p className="small"><b>Lo tienes:</b> {fit.have.join(", ")}</p>}
      {fit.hidden.length > 0 && (
        <p className="small"><b>Lo tienes, pero no sale en el CV de este perfil:</b> {fit.hidden.join(", ")}</p>
      )}
      {fit.missing.length > 0 && <p className="small"><b>No está en tu experiencia:</b> {fit.missing.join(", ")}</p>}
      {fit.unread.length > 0 && (
        <div className="small" style={{ marginBottom: 8 }}>
          <b>Revisa estos requisitos, que no pude evaluar y el porcentaje no cuenta:</b>
          <ul>{fit.unread.map((line) => <li key={line}>{line}</li>)}</ul>
        </div>
      )}
      {signals.length > 0 && (
        <p className="small"><b>Ojo, puede ser un aviso poco serio:</b> {signals.join(" ")}</p>
      )}
      <p className="muted small">Es una comparación de palabras, hecha en tu dispositivo y sin IA. Lee el aviso igual.</p>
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
