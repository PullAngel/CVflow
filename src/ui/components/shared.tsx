import { contactText, inlineLines } from "../../core/export/format";
import { useState, type ReactNode } from "react";
import type { ChangeProposal, ResumeSnapshot } from "../../core/domain/model";
import { diffWords } from "../../core/tailor/diff";
import { proposalRisk } from "../../core/tailor/proposals";

/* ------------------------------ form helpers ------------------------------ */

export function Field(props: {
  label: string; value: string; onChange: (v: string) => void;
  textarea?: boolean; placeholder?: string; type?: string; onBlur?: () => void;
}) {
  const { label, value, onChange, textarea, placeholder, type, onBlur } = props;
  return (
    <label className="field">
      <span>{label}</span>
      {textarea
        ? <textarea value={value} placeholder={placeholder} onBlur={onBlur} onChange={(e) => onChange(e.target.value)} />
        : <input type={type ?? "text"} value={value} placeholder={placeholder} onBlur={onBlur} onChange={(e) => onChange(e.target.value)} />}
    </label>
  );
}

/**
 * A text box backed by a list. It keeps the raw text locally: rebuilding the
 * value from the parsed list on every keystroke erased the separator being
 * typed, so a second item could only be pasted.
 */
export function ListField<T>(props: {
  label: string; initial: T[]; format: (list: T[]) => string; parse: (text: string) => T[];
  onChange: (list: T[]) => void; textarea?: boolean; placeholder?: string;
}) {
  const [text, setText] = useState(() => props.format(props.initial));
  return (
    <Field label={props.label} textarea={props.textarea} placeholder={props.placeholder} value={text}
      onChange={(v) => { setText(v); props.onChange(props.parse(v)); }} />
  );
}

export const splitList = (separator: string) => (text: string) =>
  text.split(separator).map((x) => x.trim()).filter(Boolean);

export function Modal(props: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <div className="modal-backdrop" onClick={props.onClose}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={props.title} onClick={(e) => e.stopPropagation()}>
        <div className="spread" style={{ marginBottom: 12 }}>
          <h2>{props.title}</h2>
          <button className="btn ghost" onClick={props.onClose} aria-label="Cerrar">✕</button>
        </div>
        {props.children}
      </div>
    </div>
  );
}

/* --------------------------- paper résumé preview -------------------------- */

export function PaperPreview({ s }: { s: ResumeSnapshot }) {
  return (
    <div className="paper">
      {s.photo && <img className="p-photo" src={s.photo} alt="" />}
      <h1>{s.fullName || "—"}</h1>
      {s.headline && <div className="p-head">{s.headline}</div>}
      {contactText(s) && <div className="p-head">{contactText(s)}</div>}
      {s.sections.map((sec) => (
        <section key={sec.sectionId}>
          <h2>{sec.title}</h2>
          {inlineLines(sec, " · ").map((line) => <div key={line}>{line}</div>)}
          {sec.items.map((item) => (
            <div key={item.id}>
              {item.title && <h3>{item.title}</h3>}
              {item.subtitle && <div className="p-sub">{item.subtitle}</div>}
              {item.body && <div>{item.body}</div>}
              {item.bullets.length > 0 && <ul>{item.bullets.map((b, i) => <li key={i}>{b}</li>)}</ul>}
              {item.meta && <div className="p-meta">{item.meta}</div>}
            </div>
          ))}
        </section>
      ))}
    </div>
  );
}

/* ------------------------- proposal (changelog) card ----------------------- */

const KIND_LABEL: Record<ChangeProposal["kind"], string> = {
  "rewrite-summary": "resumen", "rewrite-item": "reescritura", "reorder-skills": "orden · skills",
  "reorder-sections": "orden · secciones", "include-item": "incluir", "exclude-item": "excluir",
  "trim-item": "recorte", "set-headline": "titular", "reorder-bullets": "orden · logros",
  "reorder-items": "orden · proyectos", "include-skill": "sumar habilidad", "include-bullet": "sumar logro",
};

/**
 * A rewrite shown as one paragraph with only the changed words highlighted,
 * instead of the old text and the new text stacked in full. The user reads
 * the difference, not the same sentence twice.
 */
function WordDiff({ before, after }: { before: string; after: string }) {
  const tokens = diffWords(before, after);
  return (
    <div className="diff">
      <p className="worddiff">
        {tokens.map((t, i) => (
          <span key={i} className={t.type === "added" ? "add-w" : t.type === "removed" ? "del-w" : undefined}>
            {t.text}
          </span>
        ))}
      </p>
    </div>
  );
}

export function ProposalCard(props: {
  p: ChangeProposal;
  onStatus: (status: ChangeProposal["status"], editedAfter?: string) => void;
}) {
  const { p, onStatus } = props;
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(p.after);

  return (
    <div className={`card proposal ${p.status === "rejected" ? "rejected" : ""} ${p.status === "accepted" || p.status === "edited" ? "accepted" : ""}`}>
      <div className="spread">
        <span className="row" style={{ gap: 6 }}>
          <span className="kind">{KIND_LABEL[p.kind]}</span>
          {proposalRisk(p.kind) === "low" && (
            <span className="kind" title="Solo cambia el orden: no altera ningún dato, por eso viene aceptado.">
              sin riesgo
            </span>
          )}
        </span>
        {p.status !== "pending" && p.status !== "needs-confirmation" && (
          <span className="kind">{p.status === "rejected" ? "rechazado" : p.status === "edited" ? "editado" : "aceptado"}</span>
        )}
      </div>
      <div style={{ margin: "4px 0 2px", fontWeight: 600, fontSize: ".92rem" }}>{p.description}</div>
      {p.reason && <div className="muted small">{p.reason}</div>}
      {p.answers && p.answers.length > 0 && <div className="small">Responde a: {p.answers.map((a) => <span key={a} className="chip">{a}</span>)}</div>}
      {p.confirm && p.confirm.length > 0 && (
        <div className={p.status === "needs-confirmation" ? "warning" : "muted small"} role="note">
          {p.confirm.map((c) => (
            <div key={c.term} style={{ marginBottom: 4 }}>
              ¿Es cierto «<b>{c.term}</b>»? Tu línea dice: «{c.source}»
            </div>
          ))}
          {p.status === "needs-confirmation" && <div className="small">Si dices que sí, queda anotado en tu experiencia y no te lo pregunto de nuevo.</div>}
        </div>
      )}
      {p.warnings.length > 0 && (
        <div className="warning" role="note">
          Revisa antes de aceptar: «{p.warnings.join("», «")}» afirma más de lo que dice tu experiencia.
        </div>
      )}

      {(p.before || p.after) && !editing && (
        p.before && p.after
          ? <WordDiff before={p.before} after={p.after} />
          : (
            <div className="diff">
              {p.before && <div className="del">{p.before}</div>}
              {p.after && <div className="add">{p.after}</div>}
            </div>
          )
      )}
      {p.orderedList.length > 0 && p.kind !== "reorder-items" && (
        <div className="diff"><div className="add">{p.orderedList.join(" · ")}</div></div>
      )}

      {editing && (
        <div style={{ marginTop: 8 }}>
          <textarea value={draft} onChange={(e) => setDraft(e.target.value)} />
          <div className="row" style={{ marginTop: 8 }}>
            <button className="btn primary" onClick={() => { onStatus("edited", draft); setEditing(false); }}>Guardar edición</button>
            <button className="btn ghost" onClick={() => setEditing(false)}>Cancelar</button>
          </div>
        </div>
      )}

      {!editing && (
        <div className="row" style={{ marginTop: 10 }}>
          <button className="btn" onClick={() => onStatus("accepted")} disabled={p.status === "accepted"}>{p.status === "needs-confirmation" ? "Sí, es así" : "✓ Aceptar"}</button>
          <button className="btn" onClick={() => onStatus("rejected")} disabled={p.status === "rejected"}>{p.status === "needs-confirmation" ? "No" : "✕ Rechazar"}</button>
          {p.after && !p.kind.startsWith("include-") && <button className="btn ghost" onClick={() => { setDraft(p.after); setEditing(true); }}>Editar</button>}
        </div>
      )}
    </div>
  );
}
