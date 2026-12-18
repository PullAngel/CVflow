import { useRef, useState } from "react";
import { useApp } from "../../state/store";
import { ask } from "../dialog";
import {
  CONTENT_KINDS, CONTENT_LABEL, PRESET_STYLES, newCustomStyle, resolveStyle, stylesFor, withoutStyle,
  type StylePick,
} from "../../core/style/styles";
import { checkWritten, type CheckedText } from "../../core/tailor/pipeline";
import type { ContentKind, Profile, StyleChoice } from "../../core/domain/model";
import { Field } from "./shared";

const PRIVACY = "No pongas tu nombre, teléfono ni email en un estilo: viaja a la IA junto con el pedido.";

/**
 * Ajustes: the eight presets (with an example each), the person's own styles,
 * and which style each kind of text uses by default.
 */
export function WritingStylesCard() {
  const settings = useApp((s) => s.settings);
  const setSettings = useApp((s) => s.setSettings);
  const [name, setName] = useState("");
  const [guidance, setGuidance] = useState("");
  const [kinds, setKinds] = useState<ContentKind[]>([]);
  const [editing, setEditing] = useState("");

  const setDefault = (kind: ContentKind, styleId: string) => {
    const defaultStyles: StyleChoice = { ...settings.defaultStyles };
    if (styleId) defaultStyles[kind] = styleId; else delete defaultStyles[kind];
    void setSettings({ ...settings, defaultStyles });
  };
  const toggleKind = (k: ContentKind) =>
    setKinds((list) => (list.includes(k) ? list.filter((x) => x !== k) : [...list, k]));
  const reset = () => { setName(""); setGuidance(""); setKinds([]); setEditing(""); };
  const save = () => {
    if (editing) {
      void setSettings({
        ...settings,
        writingStyles: settings.writingStyles.map((s) =>
          s.id === editing ? { ...s, name: name.trim() || s.name, guidance: guidance.trim(), appliesTo: kinds } : s),
      });
    } else {
      void setSettings({ ...settings, writingStyles: [...settings.writingStyles, newCustomStyle(name, guidance, kinds)] });
    }
    reset();
  };

  return (
    <div className="card">
      <h2>Estilos de escritura</h2>
      <p className="muted small">
        Cómo suenan los textos que escribe la IA. El estilo cambia solo la voz: las reglas contra inventar
        y las de formato ATS se aplican igual, diga lo que diga el estilo.
      </p>

      <h3>Estilo de cada texto</h3>
      <p className="muted small">Un perfil puede elegir otro, y al generar puedes cambiarlo para esa vez.</p>
      {CONTENT_KINDS.map((kind) => (
        <label key={kind} className="field">
          <span>{CONTENT_LABEL[kind]}</span>
          <select value={settings.defaultStyles[kind] ?? ""} onChange={(e) => setDefault(kind, e.target.value)}>
            <option value="">{PRESET_STYLES[0].name} (base)</option>
            {stylesFor(kind, settings).filter((s) => s.id !== PRESET_STYLES[0].id).map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>
        </label>
      ))}

      <details className="section">
        <summary>Ver los {PRESET_STYLES.length} estilos con ejemplo</summary>
        <div className="inner">
          {PRESET_STYLES.map((s) => (
            <div key={s.id} style={{ marginBottom: 10 }}>
              <b className="small">{s.name}</b>
              <p className="muted small" style={{ margin: "2px 0" }}>{s.guidance}</p>
              <p className="small" style={{ margin: 0 }}><i>Ej.: {s.example}</i></p>
            </div>
          ))}
        </div>
      </details>

      <h3>Mis estilos</h3>
      {settings.writingStyles.length === 0 && <p className="muted small">Todavía no creaste ninguno.</p>}
      {settings.writingStyles.map((s) => (
        <div key={s.id} className="spread" style={{ padding: "4px 0" }}>
          <span className="small">
            <b>{s.name}</b> · {s.appliesTo.length ? s.appliesTo.map((k) => CONTENT_LABEL[k]).join(", ") : "todos los textos"}
            <br /><span className="muted">{s.guidance}</span>
          </span>
          <span className="row">
            <button className="btn ghost" onClick={() => {
              setEditing(s.id); setName(s.name); setGuidance(s.guidance); setKinds(s.appliesTo);
            }}>Editar</button>
            <button className="btn ghost" onClick={() => {
              void ask(`¿Borrar el estilo «${s.name}»? Los textos que lo usaban vuelven al estilo base.`)
                .then((ok) => { if (ok) void setSettings(withoutStyle(settings, s.id)); });
            }}>Borrar</button>
          </span>
        </div>
      ))}

      <fieldset className="card">
        <legend>{editing ? "Editar estilo" : "Nuevo estilo"}</legend>
        <Field label="Nombre" value={name} onChange={setName} placeholder="Ej: Directo para startups" />
        <Field label="Cómo tiene que sonar" textarea value={guidance} onChange={setGuidance}
          placeholder="Ej: Frases cortas, primera persona, sin formalidades. Menciona primero el resultado." />
        <p className="muted small">{PRIVACY}</p>
        <div className="row" role="group" aria-label="Textos en que se ofrece">
          {CONTENT_KINDS.map((k) => (
            <label key={k} className="row" style={{ cursor: "pointer" }}>
              <input type="checkbox" style={{ width: "auto" }} checked={kinds.includes(k)} onChange={() => toggleKind(k)} />
              {CONTENT_LABEL[k]}
            </label>
          ))}
        </div>
        <p className="muted small">Sin marcar ninguno, se ofrece en todos.</p>
        <div className="row">
          <button className="btn" disabled={!guidance.trim()} onClick={save}>{editing ? "Guardar cambios" : "Crear estilo"}</button>
          {editing && <button className="btn ghost" onClick={reset}>Cancelar</button>}
        </div>
      </fieldset>
    </div>
  );
}

/**
 * The style for one text, with the one that would be used already selected.
 * Changing it here affects only this use.
 */
export function StylePicker(props: {
  kind: ContentKind; profile: Pick<Profile, "styles"> | undefined;
  pick: StylePick; onPick: (pick: StylePick) => void; label?: string;
}) {
  const settings = useApp((s) => s.settings);
  const current = props.pick[props.kind] ?? {};
  const resolved = resolveStyle(props.kind, props.profile, settings, current.styleId);
  const set = (patch: { styleId?: string; extra?: string }) =>
    props.onPick({ ...props.pick, [props.kind]: { ...current, ...patch } });

  return (
    <div>
      <label className="field">
        <span>{props.label ?? `Estilo · ${CONTENT_LABEL[props.kind]}`}</span>
        <select value={resolved.id} onChange={(e) => set({ styleId: e.target.value })}>
          {stylesFor(props.kind, settings).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
      </label>
      <Field label="Indicación extra para esta vez (opcional)" value={current.extra ?? ""}
        onChange={(extra) => set({ extra })} placeholder="Ej: menciona que puedo empezar ya" />
    </div>
  );
}

/** The style a profile uses for each text (empty = the default in Ajustes). */
export function ProfileStyles({ profile, onChange }: { profile: Profile; onChange: (styles: StyleChoice) => void }) {
  const settings = useApp((s) => s.settings);
  const styles = profile.styles ?? {};
  return (
    <details className="section">
      <summary>Estilos de escritura de este perfil</summary>
      <div className="inner">
        {CONTENT_KINDS.map((kind) => {
          const fallback = resolveStyle(kind, undefined, settings);
          return (
            <label key={kind} className="field">
              <span>{CONTENT_LABEL[kind]}</span>
              <select value={styles[kind] ?? ""} onChange={(e) => {
                const next: StyleChoice = { ...styles };
                if (e.target.value) next[kind] = e.target.value; else delete next[kind];
                onChange(next);
              }}>
                <option value="">Como en Ajustes ({fallback.name})</option>
                {stylesFor(kind, settings).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </label>
          );
        })}
      </div>
    </details>
  );
}

/** A text the AI wrote, shown as a change to review: nothing is saved until accepted. */
export function WrittenReview(props: {
  before: string; proposal: CheckedText; onEdit: (p: CheckedText) => void;
  onAccept: () => void; onReject: () => void; rows?: number;
}) {
  const { proposal } = props;
  return (
    <div className="card">
      {props.before.trim() && (
        <>
          <span className="muted small">Ahora</span>
          <p className="small" style={{ marginTop: 2 }}>{props.before}</p>
        </>
      )}
      <span className="muted small">Propuesta (puedes editarla)</span>
      <textarea style={{ minHeight: (props.rows ?? 4) * 22 }} value={proposal.text}
        onChange={(e) => props.onEdit({ ...proposal, text: e.target.value })} />
      {proposal.blocked.length > 0 && (
        <div className="error small" role="alert">
          No está en tu experiencia: {proposal.blocked.join(", ")}. Quítalo o corrígelo para poder aceptar.
        </div>
      )}
      {proposal.warnings.length > 0 && (
        <div className="warning small">Revisa si no exagera: {proposal.warnings.join(", ")}.</div>
      )}
      <div className="row" style={{ marginTop: 6 }}>
        <button className="btn primary" disabled={proposal.blocked.length > 0 || !proposal.text.trim()}
          onClick={props.onAccept}>Aceptar</button>
        <button className="btn ghost" onClick={props.onReject}>Descartar</button>
      </div>
    </div>
  );
}

/** «Sobre mí» written by the AI for a profile, reviewed before it replaces anything. */
export function SummaryWriter({ profile, onAccept }: { profile: Profile; onAccept: (text: string) => void }) {
  const writeSummary = useApp((s) => s.writeSummary);
  const base = useApp((s) => s.base);
  const [pick, setPick] = useState<StylePick>({});
  const [proposal, setProposal] = useState<CheckedText | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const controller = useRef<AbortController | null>(null);

  const run = async () => {
    setBusy(true); setError(""); setProposal(null);
    controller.current = new AbortController();
    try {
      setProposal(await writeSummary(profile, pick, controller.current.signal));
    } catch (e) {
      if (!controller.current?.signal.aborted) setError(e instanceof Error ? e.message : "No se pudo redactar.");
    } finally {
      setBusy(false);
    }
  };
  const recheck = (p: CheckedText) => setProposal({ ...p, ...checkWritten(p.text, base, profile) });

  return (
    <details className="section">
      <summary>Proponer «Sobre mí» con IA</summary>
      <div className="inner">
        <p className="muted small">
          Lo escribe con lo que ya está en tu experiencia. Llega como cambio a revisar: tu texto actual no se toca
          hasta que lo aceptes.
        </p>
        <StylePicker kind="summary" profile={profile} pick={pick} onPick={setPick} />
        {busy ? (
          <div className="row"><div className="spinner" />
            <button className="btn ghost" onClick={() => controller.current?.abort()}>Cancelar</button></div>
        ) : (
          <button className="btn" onClick={() => void run()}>{proposal ? "Proponer otro" : "Proponer"}</button>
        )}
        {error && <p className="error">{error}</p>}
        {proposal && (
          <WrittenReview before={profile.rules.summaryOverride} proposal={proposal} onEdit={recheck}
            onAccept={() => { onAccept(proposal.text.trim()); setProposal(null); }}
            onReject={() => setProposal(null)} />
        )}
      </div>
    </details>
  );
}
