import { useApp } from "../../state/store";
import { ask } from "../dialog";

/**
 * The "Deshacer" of the last CV import. It reads the store, not the page that
 * imported, so it is still there after changing tabs or reloading, until the
 * person undoes it, closes it or the copy it relies on is gone.
 */
export function ImportUndo({ onUndone }: { onUndone?: () => void }) {
  const last = useApp((s) => s.lastImport);
  const undo = useApp((s) => s.undoLastImport);
  const dismiss = useApp((s) => s.dismissLastImport);
  if (!last) return null;

  const run = async () => {
    if (!(await ask("Vuelves a como estaba antes de importar el CV. Lo que cambiaste después también se deshace, pero queda guardado como un punto en Ajustes. ¿Continuar?"))) return;
    await undo();
    onUndone?.();
  };

  return (
    <div className="notice spread" role="status">
      <span>{last.message || "Importaste un CV."}</span>
      <span className="row">
        <button className="btn" onClick={() => void run()}>Deshacer</button>
        <button className="btn ghost" onClick={dismiss} aria-label="Cerrar aviso">Cerrar</button>
      </span>
    </div>
  );
}
