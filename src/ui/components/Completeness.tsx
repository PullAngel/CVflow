import { useApp } from "../../state/store";
import { completeness } from "../../core/completeness";

/** Where the base stands and what would improve it next. */
export function Completeness() {
  const base = useApp((s) => s.base);
  const { percent, ready, missing } = completeness(base);
  if (percent === 100) return null;
  return (
    <div className="card">
      <label className="field">
        <span>
          {percent}% completo · {ready ? "ya puedes generar un CV" : "faltan datos para generar un CV"}
        </span>
        <progress max={100} value={percent} style={{ width: "100%" }} />
      </label>
      <p className="muted small">Sigue con: {missing.slice(0, 3).join(" · ")}. Todo se guarda solo.</p>
    </div>
  );
}
