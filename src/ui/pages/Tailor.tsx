import { OfferInput } from "../components/OfferInput";
import { EnglishCv } from "../components/EnglishCv";
import { missingTranslations } from "../../core/i18n/english";
import { useState } from "react";
import { useApp } from "../../state/store";
import { Field, ListField, PaperPreview, ProposalCard, splitList } from "../components/shared";
import { ExportStep } from "./TailorExport";
import { SavedPostings, TriageCard } from "../components/Triage";
import type { ResumeSnapshot } from "../../core/domain/model";
import { compatibility, hasCompatibility } from "../../core/tailor/compatibility";
import { estimateLength } from "../../core/export/estimate";
import { recallAnswers, rememberAnswers } from "../../core/kit/answers";
import { isAIReady } from "../../core/ai/providers";

const STEP_COUNT = 4; // oferta → propuestas → edición → exportación

export function TailorPage({ onOpenSettings, onOpenBase, onImportCv }: {
  onOpenSettings: () => void; onOpenBase: () => void; onImportCv: () => void;
}) {
  // One selector per value: typing in the job textarea must not re-render
  // the step indicator, the profile picker or anything else on this page.
  const step = useApp((s) => s.session.step);
  const error = useApp((s) => s.session.error);
  const hasProfiles = useApp((s) => s.profiles.length > 0);
  const sessionRestored = useApp((s) => s.sessionRestored);
  const resetSession = useApp((s) => s.resetSession);
  const dismissRestoreNotice = useApp((s) => s.dismissRestoreNotice);
  const setSessionStep = useApp((s) => s.setSessionStep);
  const loadDemo = useApp((s) => s.loadDemo);

  if (!hasProfiles) {
    return (
      <div className="card start">
        <h1>Un CV ajustado a cada oferta</h1>
        <p className="muted">
          La IA propone los cambios a partir de tu experiencia y tú decides cuáles entran.
          Tus datos se guardan en este dispositivo.
        </p>
        <ol>
          <li><div><b>Importa tu CV</b><span>Sube un PDF o Word, o pega el texto. También puedes llenarlo a mano.</span></div></li>
          <li><div><b>Crea un perfil y pega la oferta</b><span>El perfil define idioma, longitud y qué destacar.</span></div></li>
          <li><div><b>Revisa y descarga</b><span>En PDF o DOCX, listo para enviar.</span></div></li>
        </ol>
        <div className="row">
          <button className="btn primary" onClick={onImportCv}>Importar mi CV</button>
          <button className="btn" onClick={onOpenBase}>Llenar a mano</button>
          <button className="btn" onClick={() => void loadDemo()}>Ver un ejemplo</button>
        </div>
      </div>
    );
  }

  const stepIndex =
    step === "input" || step === "analyzing" ? 0
    : step === "questions" || step === "review" ? 1
    : step === "edit" ? 2 : 3;

  return (
    <div>
      <div className="spread" style={{ marginBottom: 10 }}>
        <h1>Adaptar a una oferta</h1>
        {step !== "input" && (
          <button className="btn ghost" onClick={() => void resetSession()}>Nueva postulación</button>
        )}
      </div>
      <div className="steps" aria-hidden>
        {Array.from({ length: STEP_COUNT }, (_, i) => <span key={i} className={i <= stepIndex ? "done" : ""} />)}
      </div>

      {sessionRestored && (
        <div className="card" role="status">
          <div className="spread">
            <p className="muted small" style={{ margin: 0 }}>
              Retomamos donde lo dejaste. Tu trabajo en curso se guarda automáticamente en este dispositivo.
            </p>
            <span className="row">
              <button className="btn ghost" onClick={dismissRestoreNotice}>Entendido</button>
              <button className="btn ghost" onClick={() => void resetSession()}>Empezar de cero</button>
            </span>
          </div>
        </div>
      )}

      {error && <div className="error" role="alert">{error}</div>}

      {(step === "input" || step === "analyzing") && <InputStep onOpenSettings={onOpenSettings} />}
      {step === "questions" && <QuestionsStep />}
      {step === "review" && <ReviewStep />}
      {step === "edit" && <EditStep />}
      {step === "export" && <ExportStep onBack={() => setSessionStep("edit")} />}
    </div>
  );
}

/* --------------------------------- step 1 ---------------------------------- */

function InputStep({ onOpenSettings }: { onOpenSettings: () => void }) {
  const profiles = useApp((s) => s.profiles);
  const selectedProfileId = useApp((s) => s.selectedProfileId);
  // Only the emptiness matters here (it gates the button), so subscribe to a
  // boolean: this re-renders when the field crosses empty ↔ non-empty, not
  // on every keystroke.
  const hasJobText = useApp((s) => s.session.job.rawText.trim().length > 0);
  const step = useApp((s) => s.session.step);
  const jobUrl = useApp((s) => s.session.job.url);
  const fromSearch = useApp((s) => s.session.job.url !== "" && s.session.job.rawText.length < 600 && !s.session.job.reading);
  const aiReady = useApp((s) => isAIReady(s.settings));
  const hasKey = useApp((s) => Boolean(s.settings.apiKeys[s.settings.aiProviderId]));
  const selectProfile = useApp((s) => s.selectProfile);
  const startAnalysis = useApp((s) => s.startAnalysis);
  const startManual = useApp((s) => s.startManual);
  const cancelAnalysis = useApp((s) => s.cancelAnalysis);
  const [extra, setExtra] = useState(false);
  const [translating, setTranslating] = useState(false);
  // Only an English profile needs translations; count them only then.
  const untranslated = useApp((s) => {
    const p = s.profiles.find((x) => x.id === s.selectedProfileId);
    // Only what this CV would show in Spanish: other profiles' texts are not in it.
    return p?.rules.language === "en" ? missingTranslations(s.base, [p]).length : 0;
  });

  const configured = aiReady;

  if (step === "analyzing") {
    return (
      <div className="card" style={{ textAlign: "center" }}>
        <div className="spinner" />
        <p className="muted" style={{ marginTop: 10 }}>Analizando la oferta y comparándola con tu experiencia…</p>
        <button className="btn ghost" onClick={cancelAnalysis}>Cancelar</button>
      </div>
    );
  }

  return (
    <div className="stack">
      <div className="card">
        <label className="field">
          <span>Perfil</span>
          <select value={selectedProfileId} onChange={(e) => void selectProfile(e.target.value)}>
            {profiles.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </label>
        {untranslated > 0 && (
          <div className="notice spread" role="status">
            <span>Este perfil es en inglés y {untranslated} textos todavía saldrían en español.</span>
            <button className="btn" onClick={() => setTranslating(true)}>Traducir</button>
          </div>
        )}
        {translating && <EnglishCv onClose={() => setTranslating(false)} />}
        <OfferInput Paste={JobTextField} />
        <button className="btn ghost" onClick={() => setExtra(!extra)}>
          {extra ? "Ocultar datos opcionales" : "Agregar datos opcionales"}
        </button>
        {extra && <OptionalJobFields />}
      </div>

      {fromSearch && (
        <div className="card">
          <p className="small">
            Este aviso viene de una búsqueda y es solo un resumen.{" "}
            {jobUrl.startsWith("https://") && <a href={jobUrl} target="_blank" rel="noreferrer">Ábrelo</a>}
            {" "}y pega aquí el texto completo, o tráelo con «Link del aviso», para que el análisis sea bueno.
          </p>
        </div>
      )}
      <TriageCard />
      <SavedPostings />

      {!configured && (
        <div className="card">
          <p className="muted small" style={{ marginBottom: 8 }}>
            {hasKey
              ? "Falta elegir un modelo de IA. Se detectan automáticamente desde tu cuenta."
              : "Configura tu API key de Gemini para activar el análisis con IA. Es gratuita y se guarda solo en tu dispositivo."}
          </p>
          <button className="btn" onClick={onOpenSettings}>Abrir Ajustes</button>
        </div>
      )}

      <button className="btn primary block" disabled={!hasJobText || !configured} onClick={() => void startAnalysis()}>
        Postular: analizar con IA
      </button>

      {/*
        Guaranteed floor of usefulness: a well-formed CV from the profile
        rules alone, with no API key, no network and no proposals.
      */}
      <button className="btn block" onClick={startManual}>Continuar sin IA</button>
      <p className="muted small" style={{ textAlign: "center", marginTop: -4 }}>
        Genera y exporta el CV de este perfil directamente, sin análisis ni propuestas.
      </p>
    </div>
  );
}

/** Isolated so each keystroke re-renders only this field. */
function JobTextField() {
  const rawText = useApp((s) => s.session.job.rawText);
  const updateSessionJob = useApp((s) => s.updateSessionJob);
  return (
    <label className="field">
      <span>Texto completo de la oferta laboral</span>
      <textarea
        style={{ minHeight: 180 }}
        placeholder="Pega aquí la oferta completa…"
        value={rawText}
        onChange={(e) => updateSessionJob({ rawText: e.target.value })}
      />
    </label>
  );
}

function OptionalJobFields() {
  const company = useApp((s) => s.session.job.company);
  const website = useApp((s) => s.session.job.website);
  const url = useApp((s) => s.session.job.url);
  const personalNotes = useApp((s) => s.session.job.personalNotes);
  const updateSessionJob = useApp((s) => s.updateSessionJob);
  return (
    <div style={{ marginTop: 10 }}>
      <Field label="Empresa" value={company} onChange={(v) => updateSessionJob({ company: v })} />
      <Field label="Sitio web" value={website} onChange={(v) => updateSessionJob({ website: v })} />
      <Field label="URL de la publicación" value={url} onChange={(v) => updateSessionJob({ url: v })} />
      <Field label="Notas personales (nunca se envían a la IA)" textarea value={personalNotes}
        onChange={(v) => updateSessionJob({ personalNotes: v })} />
    </div>
  );
}

/* ------------------------------ step 1b: questions -------------------------- */

function QuestionsStep() {
  // Select the stored object, never a derived array: a selector that builds
  // a new value on every call breaks useSyncExternalStore's snapshot check.
  const analysis = useApp((s) => s.session.analysis);
  const busy = useApp((s) => s.session.busy);
  const answerQuestions = useApp((s) => s.answerQuestions);
  const cancelAnalysis = useApp((s) => s.cancelAnalysis);
  const kit = useApp((s) => s.kit);
  const setKit = useApp((s) => s.setKit);
  const profileId = useApp((s) => s.selectedProfileId);
  const questions = analysis?.questions ?? [];
  const [saved] = useState(() => recallAnswers(kit, questions, profileId));
  const [answers, setAnswers] = useState<string[]>(() => saved);
  const [keep, setKeep] = useState<boolean[]>(() => questions.map(() => false));

  if (questions.length === 0) return null;
  const compiled = questions
    .map((q, i) => `P: ${q}\nR: ${answers[i] || "(sin respuesta)"}`)
    .join("\n");

  const proceed = () => {
    const pairs = questions
      .map((question, i) => ({ question, answer: answers[i] ?? "" }))
      .filter((_, i) => keep[i]);
    if (pairs.length) void setKit(rememberAnswers(kit, pairs, profileId));
    void answerQuestions(compiled);
  };

  return (
    <div className="stack">
      <div className="card">
        <h2>Antes de continuar, falta información</h2>
        <p className="muted small">La IA no inventa nada: si la oferta pide algo que no está claro en tu experiencia, lo pregunta primero. Puedes dejar respuestas vacías.</p>
        {questions.map((q, i) => (
          <div key={i}>
            <Field label={q} value={answers[i] ?? ""}
              onChange={(v) => setAnswers(answers.map((a, j) => (j === i ? v : a)))} />
            {saved[i] && answers[i] === saved[i]
              ? <p className="muted small">Traída de tu banco de respuestas. Revísala antes de continuar.</p>
              : answers[i]?.trim() && (
                <label className="row small" style={{ cursor: "pointer" }}>
                  <input type="checkbox" style={{ width: "auto" }} checked={keep[i] ?? false}
                    onChange={(e) => setKeep(keep.map((k, j) => (j === i ? e.target.checked : k)))} />
                  {saved[i] ? "Actualizar en el banco" : "Guardar en el banco"}
                </label>
              )}
          </div>
        ))}
        {busy
          ? <div style={{ textAlign: "center" }}>
              <div className="spinner" />
              <button className="btn ghost" onClick={cancelAnalysis}>Cancelar</button>
            </div>
          : <button className="btn primary block" onClick={proceed}>Continuar</button>}
      </div>
      <AnalysisSummary />
    </div>
  );
}

/* --------------------------------- step 2 ---------------------------------- */

const SCORE_LABEL: Record<"high" | "medium" | "low", string> = {
  high: "Encaje alto",
  medium: "Encaje parcial",
  low: "Encaje bajo",
};

function AnalysisSummary() {
  const a = useApp((s) => s.session.analysis);
  if (!a) return null;
  const fit = compatibility(a);
  return (
    <div className="card">
      <div className="spread">
        <h2>{a.roleTitle || "Puesto detectado"}</h2>
        {a.seniority && <span className="chip">{a.seniority}</span>}
      </div>

      {hasCompatibility(a) && (
        <div style={{ margin: "10px 0 12px" }}>
          <div className={`score ${fit.level}`}>
            <span className="score-value">{fit.score}%</span>
            <span className="score-bar"><span style={{ width: `${fit.score}%` }} /></span>
          </div>
          <p className="muted small" style={{ marginTop: 4 }}>
            {SCORE_LABEL[fit.level]}: tu experiencia respalda {fit.matched} de {fit.matched + fit.missing} requisitos
            detectados{fit.missing > 0 ? `. Faltan ${fit.missing}, y CVFlow no los inventará.` : "."}
          </p>
        </div>
      )}
      {a.matched.length > 0 && (
        <div><span className="muted small">Cumples: </span>{a.matched.map((m) => <span key={m} className="chip ok">{m}</span>)}</div>
      )}
      {a.missing.length > 0 && (
        <div><span className="muted small">No está en tu experiencia: </span>{a.missing.map((m) => <span key={m} className="chip miss">{m}</span>)}</div>
      )}
      {a.atsKeywords.length > 0 && (
        <div><span className="muted small">Keywords ATS: </span>{a.atsKeywords.slice(0, 14).map((k) => <span key={k} className="chip">{k}</span>)}</div>
      )}
    </div>
  );
}

function ReviewStep() {
  const proposals = useApp((s) => s.session.proposals);
  const discarded = useApp((s) => s.session.discarded);
  const setProposalStatus = useApp((s) => s.setProposalStatus);
  const setAllProposals = useApp((s) => s.setAllProposals);
  const applyAccepted = useApp((s) => s.applyAccepted);

  const accepted = proposals.filter((p) => p.status === "accepted" || p.status === "edited").length;

  return (
    <div className="stack">
      <AnalysisSummary />
      <div className="spread">
        <h2>Cambios propuestos</h2>
        <span className="muted small">{accepted}/{proposals.length} aceptados</span>
      </div>
      <div className="row">
        <button className="btn" onClick={() => setAllProposals("accepted")}>Aceptar todos</button>
        <button className="btn ghost" onClick={() => setAllProposals("rejected")}>Rechazar todos</button>
      </div>
      {proposals.length === 0 && (
        <div className="card muted">La IA no propuso cambios: tu CV ya está bien alineado con esta oferta.</div>
      )}
      {proposals.map((p) => (
        <ProposalCard key={p.id} p={p} onStatus={(status, after) => setProposalStatus(p.id, status, after)} />
      ))}
      {discarded.length > 0 && (
        <div className="card">
          <h3 className="muted">Propuestas descartadas por el validador anti-invención</h3>
          {discarded.map((d, i) => (
            <p key={i} className="muted small">“{d.description}” — {d.why}</p>
          ))}
        </div>
      )}
      <button className="btn primary block" onClick={applyAccepted}>Aplicar cambios aceptados y revisar CV</button>
    </div>
  );
}

/* --------------------------------- step 3 ---------------------------------- */

function EditStep() {
  const s = useApp((st) => st.session.finalSnapshot);
  const maxPages = useApp((st) =>
    st.profiles.find((p) => p.id === st.selectedProfileId)?.rules.maxPages ?? 1);
  const updateFinalSnapshot = useApp((st) => st.updateFinalSnapshot);
  const setSessionStep = useApp((st) => st.setSessionStep);
  const [mode, setMode] = useState<"preview" | "edit">("preview");
  if (!s) return null;

  const patch = (updater: (draft: ResumeSnapshot) => void) => {
    const draft = structuredClone(s);
    updater(draft);
    updateFinalSnapshot(draft);
  };

  return (
    <div className="stack">
      <div className="row">
        <button className={`btn ${mode === "preview" ? "primary" : ""}`} onClick={() => setMode("preview")}>Vista previa</button>
        <button className={`btn ${mode === "edit" ? "primary" : ""}`} onClick={() => setMode("edit")}>Editar texto</button>
      </div>

      <LengthMeter snapshot={s} maxPages={maxPages} />

      {mode === "preview" && <PaperPreview s={s} />}

      {mode === "edit" && (
        <div>
          {s.sections.map((sec, si) => (
            <details className="section" key={sec.sectionId} open={si === 0}>
              <summary>{sec.title}</summary>
              <div className="inner">
                {sec.inline.length > 0 && (
                  <ListField label="Elementos (separados por ·)" initial={sec.inline}
                    format={(list) => list.join(" · ")} parse={splitList("·")}
                    onChange={(inline) => patch((d) => { d.sections[si].inline = inline; })} />
                )}
                {sec.items.map((item, ii) => (
                  <div key={item.id} style={{ marginBottom: 12 }}>
                    {item.title && <h3>{item.title}</h3>}
                    {item.body !== "" || sec.sectionId === "summary" ? (
                      <textarea value={item.body}
                        onChange={(e) => patch((d) => { d.sections[si].items[ii].body = e.target.value; })} />
                    ) : null}
                    {item.bullets.map((b, bi) => (
                      <div key={bi} className="row" style={{ marginTop: 6, flexWrap: "nowrap" }}>
                        <input value={b}
                          onChange={(e) => patch((d) => { d.sections[si].items[ii].bullets[bi] = e.target.value; })} />
                        <button className="btn ghost danger" aria-label="Eliminar viñeta"
                          onClick={() => patch((d) => { d.sections[si].items[ii].bullets.splice(bi, 1); })}>✕</button>
                      </div>
                    ))}
                    {item.bullets.length > 0 && (
                      <button className="btn ghost" style={{ marginTop: 6 }}
                        onClick={() => patch((d) => { d.sections[si].items[ii].bullets.push(""); })}>+ Viñeta</button>
                    )}
                  </div>
                ))}
              </div>
            </details>
          ))}
        </div>
      )}

      <button className="btn primary block" onClick={() => setSessionStep("export")}>
        Continuar a exportación →
      </button>
    </div>
  );
}

/**
 * Live length feedback against the profile's page limit. Recomputed as the
 * user edits so an overflowing CV is visible here, not discovered after
 * opening the exported PDF.
 */
function LengthMeter({ snapshot, maxPages }: { snapshot: ResumeSnapshot; maxPages: number }) {
  const est = estimateLength(snapshot, maxPages);
  return (
    <div className={`length-meter ${est.overflows ? "over" : ""}`} role="status">
      <span>≈ {est.pages} {est.pages === 1 ? "página" : "páginas"}</span>
      <span className="bar"><span style={{ width: `${Math.round(est.fill * 100)}%` }} /></span>
      <span className="muted">
        {est.overflows
          ? `supera el límite de ${maxPages} de este perfil`
          : `límite: ${maxPages}`}
      </span>
    </div>
  );
}
