import { useMemo, useRef, useState } from "react";
import { useApp } from "../../state/store";
import { checkTranslation, missingTranslations, translatableTexts, type TranslationProposal } from "../../core/i18n/english";
import { Modal } from "./shared";

interface Row extends TranslationProposal { decided?: "accepted" | "rejected" }

/**
 * The translations an English CV uses. Nothing is saved until the person
 * accepts a line, and a line that brings a figure or a technology its
 * original does not have cannot be accepted until it is corrected.
 */
export function EnglishCv({ onClose }: { onClose: () => void }) {
  const base = useApp((s) => s.base);
  const profiles = useApp((s) => s.profiles);
  const propose = useApp((s) => s.proposeMissingTranslations);
  const saveTranslations = useApp((s) => s.saveTranslations);
  const missing = useMemo(() => missingTranslations(base, profiles), [base, profiles]);
  const done = useMemo(() => {
    const en = base.translations.en;
    const has = (k: string) => Object.prototype.hasOwnProperty.call(en, k) && typeof en[k] === "string";
    return translatableTexts(base, profiles).filter((t) => has(t.source)).map((t) => ({ ...t, text: en[t.source] }));
  }, [base, profiles]);

  const [rows, setRows] = useState<Row[]>([]);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState("");
  const [error, setError] = useState("");
  const [manual, setManual] = useState<Record<string, string>>({});
  const [showDone, setShowDone] = useState(false);
  const controller = useRef<AbortController | null>(null);

  const ask = async () => {
    setBusy(true); setError(""); setProgress("");
    controller.current = new AbortController();
    try {
      const got = await propose(controller.current.signal, (d, t) => setProgress(`${d} de ${t}`));
      setRows(got);
      if (!got.length) setError("No hay textos sin traducir.");
    } catch (e) {
      if (!controller.current?.signal.aborted) setError(e instanceof Error ? e.message : "No se pudo traducir.");
    } finally {
      setBusy(false);
    }
  };

  const edit = (i: number, text: string) =>
    setRows((r) => r.map((row, j) => (j === i ? { ...row, text, ...checkTranslation(row.source, text) } : row)));
  const decide = async (i: number, decided: Row["decided"]) => {
    const row = rows[i];
    if (decided === "accepted") await saveTranslations([{ source: row.source, text: row.text }]);
    setRows((r) => r.map((x, j) => (j === i ? { ...x, decided } : x)));
  };
  const acceptClean = async () => {
    const clean = rows.filter((r) => !r.decided && !r.blocked.length && !r.warnings.length && r.text.trim());
    await saveTranslations(clean.map((r) => ({ source: r.source, text: r.text })));
    setRows((all) => all.map((r) => (clean.includes(r) ? { ...r, decided: "accepted" } : r)));
  };
  const pending = rows.filter((r) => !r.decided);
  const cleanCount = pending.filter((r) => !r.blocked.length && !r.warnings.length).length;
  const proposed = new Set(rows.map((r) => r.source));
  const unproposed = missing.filter((m) => !proposed.has(m.source));

  return (
    <Modal title="CV en inglés: traducciones" onClose={() => { controller.current?.abort(); onClose(); }}>
      <p className="muted small">
        Tus perfiles en inglés usan estas traducciones. Lo que no tenga traducción sale en español, así que nada se inventa.
        Cada traducción se revisa antes de guardarse. Las empresas, instituciones, tecnologías y certificaciones quedan con su nombre.
      </p>
      <p><b>{missing.length}</b> textos sin traducir · <b>{done.length}</b> traducidos.</p>
      {error && <div className="error" role="alert">{error}</div>}

      {missing.length > 0 && !busy && pending.length === 0 && (
        <button className="btn primary block" onClick={() => void ask()}>
          Proponer traducciones con IA ({missing.length})
        </button>
      )}
      {busy && (
        <div className="row"><div className="spinner" /> <span className="muted small">Traduciendo… {progress}</span>
          <button className="btn ghost" onClick={() => controller.current?.abort()}>Cancelar</button></div>
      )}

      {pending.length > 0 && (
        <>
          <div className="spread" style={{ marginTop: 10 }}>
            <b>Para revisar ({pending.length})</b>
            {cleanCount > 0 && <button className="btn" onClick={() => void acceptClean()}>Aceptar las {cleanCount} sin avisos</button>}
          </div>
          {rows.map((r, i) => r.decided ? null : (
            <div key={r.source} className="proposal card">
              <div className="muted small">{r.where}{r.from === "glosario" ? " · glosario" : ""}</div>
              <div className="small">{r.source}</div>
              <textarea value={r.text} onChange={(e) => edit(i, e.target.value)} aria-label="Traducción" />
              {r.blocked.length > 0 && (
                <div className="error small">Trae «{r.blocked.join("», «")}», que el original no tiene. Corrígelo para poder aceptarla.</div>
              )}
              {r.warnings.length > 0 && (
                <div className="warning small">Revisa «{r.warnings.join("», «")}»: puede afirmar más que el original.</div>
              )}
              <div className="row">
                <button className="btn primary" disabled={r.blocked.length > 0 || !r.text.trim()} onClick={() => void decide(i, "accepted")}>Aceptar</button>
                <button className="btn ghost" onClick={() => void decide(i, "rejected")}>Descartar</button>
              </div>
            </div>
          ))}
        </>
      )}

      {unproposed.length > 0 && (
        <details style={{ marginTop: 10 }}>
          <summary>Traducir a mano ({unproposed.length})</summary>
          {unproposed.map((m) => {
            const value = manual[m.source] ?? "";
            const check = value ? checkTranslation(m.source, value) : { blocked: [], warnings: [] };
            return (
              <div key={m.source} className="card">
                <div className="muted small">{m.where}</div>
                <div className="small">{m.source}</div>
                <input value={value} placeholder="Traducción al inglés" onChange={(e) => setManual({ ...manual, [m.source]: e.target.value })} />
                {check.blocked.length > 0 && <div className="error small">Trae «{check.blocked.join("», «")}», que el original no tiene.</div>}
                <button className="btn" disabled={!value.trim() || check.blocked.length > 0}
                  onClick={() => void saveTranslations([{ source: m.source, text: value }])}>Guardar</button>
              </div>
            );
          })}
        </details>
      )}

      {done.length > 0 && (
        <details open={showDone} onToggle={(e) => setShowDone((e.target as HTMLDetailsElement).open)} style={{ marginTop: 10 }}>
          <summary>Ya traducidos ({done.length})</summary>
          {done.map((d) => (
            <div key={d.source} className="spread" style={{ marginTop: 6 }}>
              <span className="small"><span className="muted">{d.source}</span><br />{d.text}</span>
              <button className="btn ghost" onClick={() => void saveTranslations([{ source: d.source, text: "" }])}>Quitar</button>
            </div>
          ))}
        </details>
      )}
    </Modal>
  );
}
