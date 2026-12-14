import { useState } from "react";
import { useApp } from "../../state/store";
import { Field } from "./shared";
import { editAnswer, relevantAnswers, suggestedAnswers } from "../../core/kit/answers";
import { id, type Answer } from "../../core/domain/model";

const copy = (text: string) => navigator.clipboard?.writeText(text);

/** Edit the bank: one general answer per question, optionally one per profile. */
export function AnswerBankEditor() {
  const kit = useApp((s) => s.kit);
  const setKit = useApp((s) => s.setKit);
  const base = useApp((s) => s.base);
  const profiles = useApp((s) => s.profiles);
  const [profileId, setProfileId] = useState("");
  const [question, setQuestion] = useState("");
  const suggestions = suggestedAnswers(base);
  const save = (next: Answer) =>
    void setKit({ ...kit, answers: kit.answers.map((a) => (a.id === next.id ? next : a)) });
  const answered = kit.answers.filter((a) => a.short || a.long).length;

  return (
    <details className="section">
      <summary>Banco de respuestas ({answered}/{kit.answers.length})</summary>
      <div className="inner">
        <p className="muted small">
          Contéstalas una vez y cópialas en cada postulación. Se guardan en este dispositivo y no se envían a la IA,
          salvo las que guardes desde sus preguntas: aparecen ya escritas cuando las repite.
        </p>
        {profiles.length > 0 && (
          <label className="field">
            <span>Estás editando</span>
            <select value={profileId} onChange={(e) => setProfileId(e.target.value)}>
              <option value="">La respuesta general</option>
              {profiles.map((p) => <option key={p.id} value={p.id}>La variante de {p.name}</option>)}
            </select>
          </label>
        )}
        {kit.answers.map((a) => {
          const own = profileId ? a.byProfile[profileId] : a;
          const suggestion = !profileId && !a.short ? suggestions[a.id] : undefined;
          return (
            <fieldset key={a.id} className="card">
              <legend>{a.question}</legend>
              <Field label="Corta" value={own?.short ?? ""} placeholder={profileId ? a.short : ""}
                onChange={(short) => save(editAnswer(a, profileId, { short }))} />
              <Field label="Larga (opcional)" textarea value={own?.long ?? ""} placeholder={profileId ? a.long : ""}
                onChange={(long) => save(editAnswer(a, profileId, { long }))} />
              {suggestion && (
                <button className="btn" onClick={() => save({ ...a, short: suggestion })}>Usar “{suggestion}”</button>
              )}
            </fieldset>
          );
        })}
        <Field label="Otra pregunta" value={question} onChange={setQuestion} placeholder="La que te hayan hecho en un aviso" />
        <button className="btn" disabled={!question.trim()} onClick={() => {
          void setKit({ ...kit, answers: [...kit.answers, { id: id(), question: question.trim(), short: "", long: "", byProfile: {}, asked: false }] });
          setQuestion("");
        }}>Agregar pregunta</button>
      </div>
    </details>
  );
}

/** The answered questions, ready to paste into the form being filled. */
export function AnswerBankCopy({ profileId }: { profileId: string }) {
  const kit = useApp((s) => s.kit);
  const posting = useApp((s) => s.session.job.rawText);
  const [copied, setCopied] = useState("");
  const answered = relevantAnswers(kit, posting, profileId);
  const button = (key: string, label: string, text: string) => (
    <button className="btn" onClick={() => { void copy(text); setCopied(key); }}>
      {copied === key ? "Copiado" : label}
    </button>
  );

  return (
    <div className="card">
      <h2>Respuestas para el formulario</h2>
      {!answered.length && (
        <p className="muted small">Todavía no hay respuestas. Se cargan en Experiencia, en “Banco de respuestas”.</p>
      )}
      {answered.map((a) => (
        <div key={a.id} className="spread" style={{ marginBottom: 8 }}>
          <span>
            <b className="small">{a.question}</b>{a.asked && <span className="chip">el aviso lo menciona</span>}
            <br />{a.short || a.long}
          </span>
          <span className="row">
            {a.short && button(`${a.id}s`, "Copiar", a.short)}
            {a.long && button(`${a.id}l`, a.short ? "Copiar larga" : "Copiar", a.long)}
          </span>
        </div>
      ))}
    </div>
  );
}
