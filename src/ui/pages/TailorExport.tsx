import { photoBank } from "../../core/photo";
import { useState } from "react";
import { useApp } from "../../state/store";
import { Field } from "../components/shared";
import { AnswerBankCopy } from "../components/AnswerBank";
import { RegisterCard } from "../components/Applications";
import { StylePicker } from "../components/WritingStyles";
import { coverage, type Place } from "../../core/tailor/coverage";
import { matchPosting } from "../../core/match/posting";
import type { StylePick } from "../../core/style/styles";
import {
  defaultFileBase, downloadMarkdown, downloadPlainText, sanitizeFileBase, toDocx, toPdf,
} from "../../core/export";
import { buildEvidence, unsupportedTerms } from "../../core/tailor/evidence";

const PLACE_LABEL: Record<Place, string> = {
  logro: "en un logro", resumen: "en el titular o el resumen", habilidades: "solo en habilidades", formación: "en tus estudios", "no aparece": "no aparece",
};

/** Where each requirement the person meets ended up in this very document. */
function Coverage() {
  const s = useApp((st) => st.session.finalSnapshot);
  const job = useApp((st) => st.session.job);
  const analysis = useApp((st) => st.session.analysis);
  const base = useApp((st) => st.base);
  const profile = useApp((st) => st.profiles.find((p) => p.id === st.selectedProfileId));
  const kit = useApp((st) => st.kit);
  if (!s || !profile || !job.rawText.trim()) return null;
  const all = matchPosting({ job, analysis, base, profile, kit });
  const rows = coverage(s, all);
  if (!rows.length) return null;
  const weak = rows.filter((r) => r.place === "no aparece" || r.place === "habilidades").length;
  return (
    <div className="card">
      <h2>Lo que pide el aviso, en este CV</h2>
      <p className="muted small">
        {weak ? `${weak} de ${rows.length} requisitos que cumples no se ven en un logro. Un logro convence más que una palabra suelta.` : "Todo lo que cumples se ve en un logro, en tu resumen o en tus estudios."}
      </p>
      <ul className="small" style={{ margin: 0, paddingLeft: 18 }}>
        {rows.map((r) => (
          <li key={r.row.req.id}>
            <b>{r.row.req.term}</b>: {PLACE_LABEL[r.place]}
            {r.place === "no aparece" && r.row.proof && <span className="muted">. Tu experiencia dice «{r.row.proof.text}» y este CV no lo muestra.</span>}
          </li>
        ))}
      </ul>
    </div>
  );
}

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
  const hasPhoto = useApp((st) => Boolean(st.base.personal.photo));
  const setProfilePhoto = useApp((st) => st.setProfilePhoto);
  const setProfilePhotoId = useApp((st) => st.setProfilePhotoId);
  const personal = useApp((st) => st.base.personal);
  const saveCurrentVersion = useApp((st) => st.saveCurrentVersion);

  /**
   * The file name follows the company field until the user types their own.
   * This screen exists to catch exactly this kind of mistake, so filling in
   * the company here must update the suggested name rather than leave a
   * stale one behind.
   */
  const [customFileBase, setCustomFileBase] = useState<string | null>(null);
  const [exported, setExported] = useState("");
  const [exportError, setExportError] = useState("");
  const contact = useApp((st) => st.session.contact);
  const setContact = useApp((st) => st.updateSessionContact);
  // Kept in the session so leaving this screen never records it twice; a CV
  // edited since then is a new version.
  const version = useApp((st) => st.versions.find((v) =>
    v.id === st.session.versionId && JSON.stringify(v.snapshot) === JSON.stringify(st.session.finalSnapshot)));
  const jobUrl = useApp((st) => st.session.job.url);
  const reading = useApp((st) => st.session.job.reading);
  const markSent = useApp((st) => st.markSent);

  if (!s || !profile) return null;
  const fileBase = customFileBase ?? defaultFileBase(s, company);

  /** Every generation becomes a history version, exactly once per session. */
  const ensureVersion = async () => {
    return version?.id ?? await saveCurrentVersion(sanitizeFileBase(fileBase)) ?? "";
  };

  const registerSent = async () => {
    await markSent(await ensureVersion(), contact);
  };

  const exportAs = async (kind: "pdf" | "docx" | "md" | "txt") => {
    setExportError("");
    try {
      await ensureVersion();
      const base = sanitizeFileBase(fileBase);
      if (kind === "pdf") await toPdf(s, `${base}.pdf`);
      if (kind === "docx") await toDocx(s, `${base}.docx`);
      if (kind === "md") await downloadMarkdown(s, base);
      if (kind === "txt") await downloadPlainText(s, base);
      setExported(kind.toUpperCase());
    } catch (e) {
      setExportError(e instanceof Error ? e.message : "No pude exportar el archivo.");
    }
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

      <Coverage />

      <div className="card">
        <h2>Exportar CV</h2>
        {hasPhoto && (
          <label className="check" style={{ marginBottom: 10 }}>
            <input type="checkbox" checked={Boolean(s.photo)} onChange={(e) => void setProfilePhoto(profile.id, e.target.checked)} />
            <span>Incluir mi foto en el CV (PDF y DOCX) <span className="muted small">· se recuerda para el perfil «{profile.name}»</span></span>
          </label>
        )}
        {hasPhoto && s.photo && photoBank(personal).length > 1 && (
          <div style={{ marginBottom: 10 }}>
            <span className="muted small">Foto de este perfil</span>
            <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
              {photoBank(personal).map((ph) => (
                <button key={ph.id} type="button" className="btn ghost" aria-pressed={ph.data === s.photo}
                  title={ph.name || "Foto"} style={{ padding: 2, outline: ph.data === s.photo ? "2px solid var(--accent, #1f4e79)" : "none" }}
                  onClick={() => void setProfilePhotoId(profile.id, ph.data === personal.photo ? undefined : ph.id)}>
                  <img src={ph.data} alt={ph.name || "Foto"} width={48} height={48} style={{ borderRadius: 6, objectFit: "cover", display: "block" }} />
                </button>
              ))}
            </div>
          </div>
        )}
        <div className="row">
          <button className="btn primary" onClick={() => void exportAs("pdf")}>PDF</button>
          <button className="btn" onClick={() => void exportAs("docx")}>DOCX</button>
          <button className="btn" onClick={() => void exportAs("md")}>Markdown</button>
          <button className="btn" onClick={() => void exportAs("txt")}>Texto plano</button>
        </div>
        {exportError && <p className="error" role="alert">{exportError}</p>}
        <p className="muted small" style={{ marginTop: 8 }} role="status">
          {exported
            ? `✓ ${exported} exportado · versión guardada en el historial.`
            : "El PDF incluye metadatos limpios (título, autor, y las palabras clave de la oferta que tu experiencia respalda). Al exportar, la versión se guarda automáticamente en el historial."}
        </p>
      </div>

      <CompanionDocsSection contact={contact} onContact={setContact} />

      <AnswerBankCopy profileId={profile.id} />

      <RegisterCard
        company={company} role={analysis?.roleTitle || reading?.title || ""} url={jobUrl} contact={contact} profileName={profile.name}
        onSent={registerSent}
      />
    </div>
  );
}

/**
 * Application documents. Extracted from the export step because it owns its
 * own selection state and async lifecycle — keeping it inline made the
 * parent hard to follow for no benefit.
 */
function CompanionDocsSection({ contact, onContact }: { contact: string; onContact: (v: string) => void }) {
  const analysis = useApp((st) => st.session.analysis);
  const companion = useApp((st) => st.session.companion);
  const busy = useApp((st) => st.session.busy);
  const buildCompanion = useApp((st) => st.buildCompanion);
  const base = useApp((st) => st.base);
  const company = useApp((st) => st.session.job.company);
  const profile = useApp((st) => st.profiles.find((p) => p.id === st.selectedProfileId));
  const [pick, setPick] = useState<StylePick>({});

  const [wantEmail, setWantEmail] = useState(true);
  const [wantReferral, setWantReferral] = useState(true);
  const [wantRecruiter, setWantRecruiter] = useState(false);
  const [wantWhy, setWantWhy] = useState(true);
  const [wantLetter, setWantLetter] = useState(false);

  const copy = (text: string) => navigator.clipboard?.writeText(text);
  const anyDoc = wantEmail || wantReferral || wantRecruiter || wantWhy || wantLetter;
  // The contact's name is filled in here; it is never sent to the AI.
  const named = (text: string) => (contact.trim() ? text.replace(/\[Contacto\]/g, contact.trim()) : text);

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
        [companion.email.subject, companion.email.body, companion.coverLetter,
          companion.referralMessage, companion.recruiterMessage, companion.whyCompany].join("\n"),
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

      <Field label="Contacto (referido o quien recluta, opcional)" value={contact} onChange={onContact} />
      <div className="row" role="group" aria-label="Documentos a mostrar">
        <label className="row" style={{ cursor: "pointer" }}>
          <input type="checkbox" style={{ width: "auto" }} checked={wantEmail}
            onChange={(e) => setWantEmail(e.target.checked)} /> Correo
        </label>
        <label className="row" style={{ cursor: "pointer" }}>
          <input type="checkbox" style={{ width: "auto" }} checked={wantReferral}
            onChange={(e) => setWantReferral(e.target.checked)} /> Pedido de referido
        </label>
        <label className="row" style={{ cursor: "pointer" }}>
          <input type="checkbox" style={{ width: "auto" }} checked={wantRecruiter}
            onChange={(e) => setWantRecruiter(e.target.checked)} /> Mensaje a quien recluta
        </label>
        <label className="row" style={{ cursor: "pointer" }}>
          <input type="checkbox" style={{ width: "auto" }} checked={wantWhy}
            onChange={(e) => setWantWhy(e.target.checked)} /> ¿Por qué esta empresa?
        </label>
        <label className="row" style={{ cursor: "pointer" }}>
          <input type="checkbox" style={{ width: "auto" }} checked={wantLetter}
            onChange={(e) => setWantLetter(e.target.checked)} /> Carta
        </label>
      </div>

      <details className="section">
        <summary>Estilo de escritura</summary>
        <div className="inner">
          <p className="muted small">
            Ya viene elegido el de tu perfil o el de Ajustes. Cambiarlo acá vale solo para esta vez.
            No pongas tu nombre, teléfono ni email en la indicación extra: viaja a la IA.
          </p>
          <StylePicker kind="coverLetter" profile={profile} pick={pick} onPick={setPick} label="Carta y «¿Por qué esta empresa?»" />
          <StylePicker kind="email" profile={profile} pick={pick} onPick={setPick} label="Correo" />
          <StylePicker kind="linkedin" profile={profile} pick={pick} onPick={setPick} label="Mensajes de LinkedIn" />
          {companion && !busy && (
            <button className="btn" onClick={() => void buildCompanion(pick)}>Volver a generar con estos estilos</button>
          )}
        </div>
      </details>

      {!companion && anyDoc && (
        busy
          ? <div className="spinner" />
          : <button className="btn block" style={{ marginTop: 10 }} onClick={() => void buildCompanion(pick)}>
              Generar documentos seleccionados
            </button>
      )}
      {companion && busy && <div className="spinner" />}

      {companion && (
        <div className="stack" style={{ marginTop: 10 }}>
          {wantEmail && (
            <DocCard
              title={`Correo · ${companion.email.subject}`}
              text={named(companion.email.body)}
              onCopy={() => copy(named(`${companion.email.subject}\n\n${companion.email.body}`))}
              open
            />
          )}
          {wantReferral && companion.referralMessage && (
            <DocCard title="Pedido de referido" text={named(companion.referralMessage)} onCopy={() => copy(named(companion.referralMessage))} />
          )}
          {wantRecruiter && companion.recruiterMessage && (
            <DocCard title="Mensaje a quien recluta" text={named(companion.recruiterMessage)} onCopy={() => copy(named(companion.recruiterMessage))} />
          )}
          {wantWhy && companion.whyCompany && (
            <DocCard title="¿Por qué esta empresa?" text={named(companion.whyCompany)} onCopy={() => copy(named(companion.whyCompany))} />
          )}
          {wantLetter && (
            <DocCard
              title="Carta de presentación"
              text={companion.coverLetter}
              onCopy={() => copy(companion.coverLetter)}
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
