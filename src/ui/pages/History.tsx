import { useState } from "react";
import { ask } from "../dialog";
import { useApp } from "../../state/store";
import { Modal, PaperPreview } from "../components/shared";
import { toPlainText } from "../../core/export";
import { diffLines } from "../../core/tailor/diff";
import { ApplicationsView } from "../components/Applications";
import type { Version } from "../../core/domain/model";

export function HistoryPage(props: { onRestore: () => void }) {
  const [part, setPart] = useState<"postulaciones" | "versiones">("postulaciones");
  return (
    <div>
      <h1>Historial</h1>
      <div className="row subtabs" role="tablist">
        <button role="tab" aria-selected={part === "postulaciones"} className={`btn ${part === "postulaciones" ? "primary" : ""}`} onClick={() => setPart("postulaciones")}>Postulaciones</button>
        <button role="tab" aria-selected={part === "versiones"} className={`btn ${part === "versiones" ? "primary" : ""}`} onClick={() => setPart("versiones")}>Versiones del CV</button>
      </div>
      {part === "postulaciones" ? <ApplicationsView /> : <VersionsView onRestore={props.onRestore} />}
    </div>
  );
}

function VersionsView(props: { onRestore: () => void }) {
  const versions = useApp((s) => s.versions);
  const deleteVersion = useApp((s) => s.deleteVersion);
  const restoreVersion = useApp((s) => s.restoreVersion);
  const [viewing, setViewing] = useState<Version | null>(null);
  const [compareA, setCompareA] = useState<Version | null>(null);
  const [compareB, setCompareB] = useState<Version | null>(null);

  const pickCompare = (v: Version) => {
    if (!compareA) { setCompareA(v); return; }
    if (compareA.id === v.id) { setCompareA(null); return; }
    setCompareB(v);
  };

  return (
    <div>
      <h2>Versiones del CV</h2>
      <p className="muted small">
        Cada generación queda guardada como una versión independiente.
        {compareA ? " Selecciona una segunda versión para compararlas." : " Toca “Comparar” en dos versiones para ver sus diferencias."}
      </p>

      {versions.length === 0 && (
        <div className="empty card"><span className="glyph">⧗</span><p className="muted">Aún no hay versiones. Genera tu primer CV adaptado y guárdalo.</p></div>
      )}

      {versions.map((v) => (
        <div key={v.id} className="card">
          <div className="spread">
            <div>
              <b>{v.label}</b>
              <div className="muted small">
                {new Date(v.createdAt).toLocaleString()} · {v.snapshot.language === "es" ? "Español" : "English"}
                {v.jobTitle ? ` · ${v.jobTitle}` : ""}
                {v.sentAt ? ` · Enviada el ${new Date(v.sentAt).toLocaleDateString()}` : ""}
                {v.contact ? ` · ${v.contact}` : ""}
              </div>
            </div>
          </div>
          <div className="row" style={{ marginTop: 8 }}>
            <button className="btn" onClick={() => setViewing(v)}>Ver</button>
            <button className={`btn ${compareA?.id === v.id ? "primary" : ""}`} onClick={() => pickCompare(v)}>
              {compareA?.id === v.id ? "Seleccionada" : "Comparar"}
            </button>
            <button className="btn" onClick={() => { restoreVersion(v); props.onRestore(); }}>Restaurar</button>
            <button className="btn ghost danger" onClick={() => { void ask("¿Eliminar esta versión?").then((ok) => { if (ok) void deleteVersion(v.id); }); }}>Eliminar</button>
          </div>
        </div>
      ))}

      {viewing && (
        <Modal title={viewing.label} onClose={() => setViewing(null)}>
          <PaperPreview s={viewing.snapshot} />
        </Modal>
      )}

      {compareA && compareB && (
        <Modal title={`Diferencias · ${compareA.label} → ${compareB.label}`} onClose={() => { setCompareA(null); setCompareB(null); }}>
          <div className="diff" style={{ fontFamily: "var(--mono)", fontSize: ".78rem" }}>
            {diffLines(toPlainText(compareA.snapshot), toPlainText(compareB.snapshot)).map((l, i) => (
              <div key={i} className={l.type === "added" ? "add" : l.type === "removed" ? "del" : "same"}>
                {l.text || " "}
              </div>
            ))}
          </div>
        </Modal>
      )}
    </div>
  );
}
