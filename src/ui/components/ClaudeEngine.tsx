import { useState } from "react";
import { useApp } from "../../state/store";
import { CLAUDE_MODELS, MOMENTS } from "../../core/ai/providers/claudeModels";
import { callLog, usage } from "../../core/ai/providers/claude";

/** Settings for the keyless engine: what runs on which model, and what was used. */
export function ClaudeEngineCard() {
  const settings = useApp((s) => s.settings);
  const setSettings = useApp((s) => s.setSettings);
  const [, refresh] = useState(0);
  return (
    <div className="card">
      <h2>Motor: Claude</h2>
      <p className="muted small">
        Sin API key. Cada consulta se hace con tu cuenta de Claude y cuenta contra el uso de tu plan; la primera
        vez te pedirá permiso. Si un modelo no está disponible, Claude usa uno equivalente.
      </p>
      <table className="small">
        <tbody>
          {Object.values(MOMENTS).map((m) => (
            <tr key={m.label}>
              <td>{m.label}</td>
              <td><b>{CLAUDE_MODELS[m.effort].label}</b>{"high" in m && m.high ? " · esfuerzo alto" : ""}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <label className="row" style={{ cursor: "pointer", marginTop: 8 }}>
        <input type="checkbox" style={{ width: "auto" }} checked={settings.deepTailor}
          onChange={(e) => void setSettings({ ...settings, deepTailor: e.target.checked })} />
        <span>Usar {CLAUDE_MODELS.deep.label} también al proponer cambios al CV</span>
      </label>
      <p className="muted small">Más cuidado en la redacción, pero gasta más de tu plan. El resto sigue con {CLAUDE_MODELS.fast.label}.</p>
      <p className="small" role="status">
        En esta sesión: {usage.fast} consultas con {CLAUDE_MODELS.fast.label}, {usage.deep} con {CLAUDE_MODELS.deep.label}
        {" "}({usage.web} con búsqueda web).{" "}
        <button className="btn ghost" onClick={() => refresh((n) => n + 1)}>Actualizar</button>
      </p>
      {callLog.length > 0 && (
        <details className="small">
          <summary>Detalle de las últimas {callLog.length} consultas</summary>
          <div style={{ overflowX: "auto" }}>
            <table className="small">
              <thead><tr><th>Para qué</th><th>Respondió</th><th>Tardó</th><th>Enviado</th><th>Recibido</th></tr></thead>
              <tbody>
                {callLog.map((c, i) => (
                  <tr key={i}>
                    <td>{c.task}</td>
                    <td>{c.model}{c.thinking ? ` · pedido en ${c.thinking === "high" ? "alto" : c.thinking}` : ""}</td>
                    <td>{c.seconds} s</td><td>{c.sent.toLocaleString("es-AR")} letras</td><td>{c.received.toLocaleString("es-AR")} letras</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="muted small">Claude dice qué modelo respondió, pero no confirma con cuánto esfuerzo lo hizo ni cuánto gastó.</p>
        </details>
      )}
      <p className="muted small">La página no puede ver cuánto te queda del plan: si se acaba, Claude lo avisa y la app espera.</p>
    </div>
  );
}
