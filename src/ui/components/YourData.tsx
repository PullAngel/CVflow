import { useEffect, useState } from "react";
import { ask } from "../dialog";
import { getAccountSync } from "../../core/storage/accountHandle";

const when = (t: number) => (t ? new Date(t).toLocaleString([], { dateStyle: "short", timeStyle: "short" }) : "");

/** Where the data lives, and the three things that can be done about it. Only in the build that has an account. */
export function YourDataCard() {
  const sync = getAccountSync();
  const [, refresh] = useState(0);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => sync?.subscribe(() => refresh((n) => n + 1)), [sync]);
  if (!sync) return null;
  const st = sync.status();

  const saveNow = async () => {
    setBusy(true); setMsg("");
    try { await sync.flush(); setMsg(sync.status().error || "✓ Guardado."); } finally { setBusy(false); }
  };
  const restore = async () => {
    if (!(await ask("Esto cambia tus datos actuales por la versión anterior guardada en tu cuenta. Los actuales quedan como nueva «versión anterior», así que puedes volver atrás. ¿Continuar?"))) return;
    setBusy(true); setMsg("");
    try { await sync.restorePrevious(); setMsg("✓ Listo: volviste a la versión anterior."); }
    catch (e) { setMsg(e instanceof Error ? e.message : "No pude recuperarla."); }
    finally { setBusy(false); }
  };

  return (
    <div className="card">
      <h2>Tus datos</h2>
      {st.kind === "cuenta" && (
        <p className="small">
          Tu CV, perfiles, postulaciones, versiones, banco de respuestas y ajustes se guardan en este navegador y en tu espacio privado de Claude,
          que solo ves tú. Si abres CVFlow en otro navegador o en el teléfono con la misma cuenta, aparecen ahí.
        </p>
      )}
      {st.kind === "local" && <p className="small">{st.note || "Tus datos quedan solo en este navegador."}</p>}
      {st.kind === "cargando" && <p className="muted small">Conectando con tu cuenta…</p>}
      {st.kind === "cuenta" && st.lastAt > 0 && <p className="muted small">Última copia en tu cuenta: {when(st.lastAt).replace(/\.$/, "")}.</p>}
      {st.note && st.kind !== "local" && <p className="muted small">{st.note}</p>}
      {st.error && <p className="error" role="alert">{st.error}</p>}
      {st.persisted === false && (
        <p className="muted small">Este navegador puede borrar datos de sitios si se queda sin espacio. La copia en tu cuenta y los respaldos te protegen de eso.</p>
      )}
      <p className="muted small">Nada se borra solo. Solo se borra con el botón «Borrar todos los datos», que pide confirmación.</p>
      {st.kind === "cuenta" && (
        <div className="row">
          <button className="btn" disabled={busy} onClick={() => void saveNow()}>Guardar ahora</button>
          {st.prevAt > 0 && <button className="btn ghost" disabled={busy} onClick={() => void restore()}>Volver a la versión anterior ({when(st.prevAt)})</button>}
        </div>
      )}
      {msg && <p className={msg.startsWith("✓") ? "muted small" : "error"} role="status" style={{ marginTop: 8 }}>{msg}</p>}
    </div>
  );
}
