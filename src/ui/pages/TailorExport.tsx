import { useState } from "react";
import { useApp } from "../../state/store";
import { Field } from "../components/shared";
import { AnswerBankCopy } from "../components/AnswerBank";
import {
  defaultFileBase, downloadMarkdown, downloadPlainText, sanitizeFileBase, toDocx, toPdf,
} from "../../core/export";
import { buildEvidence, unsupportedTerms } from "../../core/tailor/evidence";

/**
 * Final review before export. One screen to confirm profile, language,
 * company and file name, choose which companion documents to generate,
 * and export — the last mile of the "5 minutes from offer to applying" goal.
 *
 * The version is saved automatically on the first export (no extra click,
 * nothing to forget): every generation ends up in the history.
 */
export function ExportStep({ onBack }: { onBack: () => void }) {
  const s = useApp((st) => st.session.finalSnapshot);
  const analysis = useApp((st) => st.session.analysis);
  const company = useApp((st) => st.session.job.company);
  const profile = useApp((st) => st.profiles.find((p) => p.id === st.selectedProfileId));
  const updateSessionJob = useApp((st) => st.updateSessionJob);
  const saveCurrentVersion = useApp((st) => st.saveCurrentVersion);

  /**
   * The file name follows the company field until the user types their own.
   * This screen exists to catch exactly this kind of mistake, so filling in
   * the company here must update the suggested name rather than leave a
   * stale one behind.
   */
  const [customFileBase, setCustomFileBase] = useState<string | null>(null);
  const [versionSaved, setVersionSaved] = useState(false);
  const [exported, setExported] = useState("");

  if (!s || !profile) return null;
  const fileBase = customFileBase ?? defaultFileBase(s, company);

  /** Every generation becomes a history version, exactly once per session. */
  const ensureVersion = async () => {
    if (versionSaved) return;
    await saveCurrentVersion(sanitizeFileBase(fileBase));
    setVersionSaved(true);
  };

  const exportAs = async (kind: "pdf" | "docx" | "md" | "txt") => {
    await ensureVersion();
    const base = sanitizeFileBase(fileBase);
    if (kind === "pdf") await toPdf(s, `${base}.pdf`);
    if (kind === "docx") await toDocx(s, `${base}.docx`);
    if (kind === "md") downloadMarkdown(s, base);
    if (kind === "txt") downloadPlainText(s, base);
    setExported(kind.toUpperCase());
  };

  return (
    <div className="stack">
      <div className="card">
        <div className="spread">
          <h2>Revisión final</h2>
          <button className="btn ghost" onClick={onBack}>← Volver a editar</button>
        </div>
        <div className="row" style={{ marginBottom: 8 }}>
          <span className="chip">Perfil: {profile.name}</span>
          <span className="chip">Idioma: {s.language === "es" ? "Español" : "English"}</span>
          {analysis?.roleTitle && <span className="chip">{analysis.roleTitle}</span>}
        </div>
        <Field
          label="Empresa (usada en carta, correo y nombre de archivo)"
          value={company}
          onChange={(v) => updateSessionJob({ company: v })}
        />
        <Field
          label="Nombre del archivo (sin extensión)"
          value={fileBase}
          onChange={setCustomFileBase}
        />
      </div>

      <div className="card">
        <h2>Exportar CV</h2>
        <div className="row">
          <button className="btn primary" onClick={() => void exportAs("pdf")}>PDF</button>
          <button className="btn" onClick={() => void exportAs("docx")}>DOCX</button>
          <button className="btn" onClick={() => void exportAs("md")}>Markdown</button>
          <button className="btn" onClick={() => void exportAs("txt")}>Texto plano</button>
        </div>
        <p className="muted small" style={{ marginTop: 8 }} role="status">
          {exported
            ? `✓ ${exported} exportado · versión guardada en el historial.`
            : "El PDF incluye metadatos limpios (título, autor, y las palabras clave de la oferta que tu experiencia respalda). Al exportar, la versión se guarda automáticamente en el historial."}
        </p>
      </div>

      <CompanionDocsSection />

      <AnswerBankCopy profileId={profile.id} />
    </div>
  );
}

/**
 * Application documents. Extracted from the export step because it owns its
 * own selection state and async lifecycle — keeping it inline made the
 * parent hard to follow for no benefit.
 */
function CompanionDocsSection() {
  const analysis = useApp((st) => st.session.analysis);
  const companion = useApp((st) => st.session.companion);
  const busy = useApp((st) => st.session.busy);
  const buildCompanion = useApp((st) => st.buildCompanion);
  const base = useApp((st) => st.base);
  const company = useApp((st) => st.session.job.company);

  const [wantEmail, setWantEmail] = useState(true);
  const [wantLetter, setWantLetter] = useState(true);
  const [wantLinkedin, setWantLinkedin] = useState(false);

  const copy = (text: string) => navigator.clipboard?.writeText(text);
  const anyDoc = wantEmail || wantLetter || wantLinkedin;

  // Manual mode produces a CV without analysing a posting, so there is no
  // job context to write a letter from. Say so plainly instead of offering
  // a button that cannot work.
  if (!analysis) {
    return (
      <div className="card">
        <h2>Documentos de postulación</h2>
        <p className="muted small">
          Disponibles cuando analizas una oferta con IA. Este CV se generó en modo manual,
          así que no hay una oferta analizada de la que partir.
        </p>
      </div>
    );
  }

  const unverified = companion
    ? unsupportedTerms(
        [companion.email.subject, companion.email.body, companion.coverLetter, companion.linkedinMessage].join("\n"),
        buildEvidence(base, [company, analysis.roleTitle]),
      )
    : [];

  return (
    <div className="card">
      <h2>Documentos de postulación</h2>
      <p className="muted small">
        Los redacta la IA a partir de tu CV: léelos antes de enviarlos. Tu nombre se inserta
        localmente, nunca viaja a la IA.
      </p>
      {unverified.length > 0 && (
        <div className="warning" role="alert">
          Comprueba estos términos, que no aparecen en tu experiencia: {unverified.join(", ")}.
        </div>
      )}

      <div className="row" role="group" aria-label="Documentos a generar">
        <label className="row" style={{ cursor: "pointer" }}>
          <input type="checkbox" style={{ width: "auto" }} checked={wantEmail}
            onChange={(e) => setWantEmail(e.target.checked)} /> Correo
        </label>
        <label className="row" style={{ cursor: "pointer" }}>
          <input type="checkbox" style={{ width: "auto" }} checked={wantLetter}
            onChange={(e) => setWantLetter(e.target.checked)} /> Carta
        </label>
        <label className="row" style={{ cursor: "pointer" }}>
          <input type="checkbox" style={{ width: "auto" }} checked={wantLinkedin}
            onChange={(e) => setWantLinkedin(e.target.checked)} /> LinkedIn
        </label>
      </div>

      {!companion && anyDoc && (
        busy
          ? <div className="spinner" />
          : <button className="btn block" style={{ marginTop: 10 }} onClick={() => void buildCompanion()}>
              Generar documentos seleccionados
            </button>
      )}

      {companion && (
        <div className="stack" style={{ marginTop: 10 }}>
          {wantEmail && (
            <DocCard
              title={`Correo · ${companion.email.subject}`}
              text={companion.email.body}
              onCopy={() => copy(`${companion.email.subject}\n\n${companion.email.body}`)}
              open
            />
          )}
          {wantLetter && (
            <DocCard
              title="Carta de presentación"
              text={companion.coverLetter}
              onCopy={() => copy(companion.coverLetter)}
            />
          )}
          {wantLinkedin && (
            <DocCard
              title="Mensaje para LinkedIn"
              text={companion.linkedinMessage}
              onCopy={() => copy(companion.linkedinMessage)}
            />
          )}
        </div>
      )}
    </div>
  );
}

function DocCard(props: { title: string; text: string; onCopy: () => void; open?: boolean }) {
  return (
    <details className="section" open={props.open}>
      <summary>{props.title}</summary>
      <div className="inner">
        <p style={{ whiteSpace: "pre-wrap" }}>{props.text}</p>
        <button className="btn" onClick={props.onCopy}>Copiar</button>
      </div>
    </details>
  );
}
