import { useState } from "react";
import { useApp } from "../../state/store";
import { ask } from "../dialog";

const when = (t: number) => new Date(t).toLocaleString([], { dateStyle: "short", timeStyle: "short" });

/** The copies kept before an import or a photo change, so a mistake can be undone. */
export function RestorePoints() {
  const points = useApp((s) => s.restorePoints);
  const restoreFromPoint = useApp((s) => s.restoreFromPoint);
  const deletePoint = useApp((s) => s.deletePoint);
  const savePoint = useApp((s) => s.savePoint);
  const [msg, setMsg] = useState("");

  const back = async (id: string, reason: string) => {
    if (!(await ask(`Vuelves a tu información tal como estaba «${reason}». Lo que hay ahora queda guardado como otro punto, así que puedes volver atrás de nuevo. ¿Continuar?`))) return;
    await restoreFromPoint(id);
    setMsg("✓ Listo: tu información volvió a ese punto.");
  };

  return (
    <div className="card">
      <h2>Puntos de restauración</h2>
      <p className="muted small">
        Antes de importar un CV o de cambiar algo grande, CVFlow guarda una copia de tu experiencia y de tus perfiles.
        Guarda los últimos 8. Aquí puedes volver a cualquiera.
      </p>
      <div className="row"><button className="btn" onClick={() => void savePoint("Guardado a mano").then(() => setMsg("✓ Guardé un punto."))}>Guardar un punto ahora</button></div>
      {points.length === 0 && <p className="muted small">Todavía no hay ninguno.</p>}
      {points.map((p) => (
        <div key={p.id} className="spread" style={{ marginTop: 8 }}>
          <span>
            <b>{p.reason}</b>
            <span className="muted small"> · {when(p.at)} · {p.base.experiences.length} experiencias, {p.profiles.length} perfiles</span>
          </span>
          <span className="row">
            <button className="btn" onClick={() => void back(p.id, p.reason)}>Volver aquí</button>
            <button className="btn ghost" onClick={() => void deletePoint(p.id)}>Quitar</button>
          </span>
        </div>
      ))}
      {msg && <p className="muted small" role="status" style={{ marginTop: 8 }}>{msg}</p>}
    </div>
  );
}
