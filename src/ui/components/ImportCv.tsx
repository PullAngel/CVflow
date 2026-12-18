import { useRef, useState } from "react";
import { useApp } from "../../state/store";
import { Field, Modal } from "./shared";
import { docxToText } from "../../core/import/docxText";
import { pdfToText } from "../../core/import/pdfText";
import { photoFromCvFile } from "../photoImage";
import {
  buildDraft, extractContact, guessName, looksScrambled, mergeImport, redactCvText,
  type CandidateSection, type ImportDraft,
} from "../../core/import/cvImport";
import { extractCv } from "../../core/tailor/pipeline";
import { isAIReady } from "../../core/ai/providers";
import { id, ProfileSchema } from "../../core/domain/model";
import { hasDemoData, stripDemoData } from "../../core/demo/demoData";

const SECTION_LABEL: Record<CandidateSection, string> = {
  experiences: "Experiencia", projects: "Proyectos", education: "Educación", courses: "Cursos",
  certifications: "Certificaciones", activities: "Práctica y comunidad", languages: "Idiomas",
  skills: "Habilidades",
};

/** The PDF library is heavy: it is downloaded only when a PDF is chosen. */
async function readPdf(data: ArrayBuffer): Promise<string> {
  const [pdfjs, worker] = await Promise.all([
    import("pdfjs-dist"), import("pdfjs-dist/build/pdf.worker.min.mjs?url"),
  ]);
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  return pdfToText(data, pdfjs);
}

/** Paste or upload a CV, check what was understood, add what you tick. */
export function ImportCv({ onClose, onImported, onOpenSettings }: {
  onClose: () => void; onImported: (count: number) => void; onOpenSettings: () => void;
}) {
  const settings = useApp((s) => s.settings);
  const [text, setText] = useState("");
  const [name, setName] = useState<string | null>(null);
  const [draft, setDraft] = useState<ImportDraft | null>(null);
  const [ticked, setTicked] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const request = useRef<AbortController | null>(null);
  const demo = useApp((s) => hasDemoData(s.base));
  const noEmail = useApp((s) => !s.base.personal.email);
  // When the base is the demo or has no contact yet, the CV's own data is what the person expects.
  const [removeDemo, setRemoveDemo] = useState(true);
  const [usePersonal, setUsePersonal] = useState<boolean | null>(null);
  const [foundPhoto, setFoundPhoto] = useState<string | null>(null);
  const hadPhoto = useApp((s) => Boolean(s.base.personal.photo));
  const [usePhoto, setUsePhoto] = useState<boolean | null>(null);
  // The CV's photo is kept in the bank; it only becomes the default when there is none yet.
  const takePhoto = usePhoto ?? true;
  const replacePersonal = usePersonal ?? (demo || noEmail);

  const aiReady = isAIReady(settings);
  const fullName = name ?? guessName(text);

  const close = () => { request.current?.abort(); onClose(); };

  const readFile = async (file: File) => {
    setError("");
    try {
      const name = file.name.toLowerCase();
      setText(name.endsWith(".pdf") ? await readPdf(await file.arrayBuffer())
        : name.endsWith(".docx") ? await docxToText(await file.arrayBuffer())
        : await file.text());
      setName(null);
      setFoundPhoto(await photoFromCvFile(file));
      setUsePhoto(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "No pude leer el archivo.");
    }
  };

  const analyze = async () => {
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    setError("");
    try {
      const extracted = await extractCv(redactCvText(text, fullName), settings, controller.signal);
      const next = buildDraft(extracted, extractContact(text, fullName), text);
      setDraft(next);
      setTicked(new Set(next.candidates.filter((c) => !c.unverified.length).map((c) => c.key)));
    } catch (e) {
      if (!controller.signal.aborted) setError(e instanceof Error ? e.message : "No se pudo leer el CV.");
    } finally {
      setBusy(false);
    }
  };

  const save = async () => {
    if (!draft) return;
    const { base: current, profiles, setBase, saveProfile, savePoint } = useApp.getState();
    await savePoint("Antes de importar un CV");
    const base = demo && removeDemo ? stripDemoData(current) : current;
    await setBase(mergeImport(base, draft, ticked, { replacePersonal, photo: foundPhoto && takePhoto ? foundPhoto : undefined, photoAsDefault: !hadPhoto }));
    // A profile is the other thing needed to tailor; create one so the next
    // step is pasting a job posting.
    if (!profiles.length) {
      await saveProfile(ProfileSchema.parse({ id: id(), name: "General", createdAt: Date.now(), updatedAt: Date.now() }));
    }
    onImported(ticked.size);
  };

  const toggle = (key: string) => setTicked((current) => {
    const next = new Set(current);
    if (!next.delete(key)) next.add(key);
    return next;
  });

  return (
    <Modal title="Importar mi CV" onClose={close}>
      {!draft && (
        <>
          <p className="muted small">
            Sube un PDF, .docx o .txt, o pega el texto. El archivo se lee en tu dispositivo.
          </p>
          <label className="field">
            <span>Archivo</span>
            <input type="file" accept=".pdf,.docx,.txt,.md" disabled={busy}
              onChange={(e) => { const file = e.target.files?.[0]; if (file) void readFile(file); }} />
          </label>
          <Field label="Texto del CV" textarea value={text} onChange={setText}
            placeholder="Pega aquí el contenido de tu CV…" />
          {text && (
            <>
              <Field label="Tu nombre (se quita antes de enviar)" value={fullName} onChange={setName} />
              <details className="section">
                <summary>Ver el texto que se enviará a la IA</summary>
                <div className="inner">
                  <p className="small" style={{ whiteSpace: "pre-wrap" }}>{redactCvText(text, fullName)}</p>
                </div>
              </details>
              {looksScrambled(text) && (
                <div className="warning">
                  El texto parece mezclado por columnas. Revísalo y ordénalo antes de seguir, o sube el .docx.
                </div>
              )}
              <p className="muted small">
                Se quitan nombre, correo, teléfono y enlaces. Si hay otro dato personal (documento,
                dirección), bórralo del texto antes de continuar.
              </p>
            </>
          )}
          {error && <div className="error" role="alert">{error}</div>}
          {!aiReady ? (
            <>
              <div className="warning">Para leer tu CV hace falta la API key gratuita de Gemini y un modelo elegido.</div>
              <button className="btn primary block" onClick={onOpenSettings}>Abrir Ajustes</button>
            </>
          ) : busy ? (
            <>
              <div className="spinner" />
              <p className="muted small">Claude está leyendo tu CV. Puede tardar hasta un minuto.</p>
              <button className="btn block" onClick={() => { request.current?.abort(); setBusy(false); }}>Cancelar</button>
            </>
          ) : (
            <button className="btn primary block" disabled={text.trim().length < 80} onClick={() => void analyze()}>
              Leer mi CV
            </button>
          )}
        </>
      )}

      {draft && (
        <>
          <p className="muted small">
            Desmarca lo que no quieras. Lo que no coincide con tu CV empieza desmarcado.
            Se agrega a lo que ya tengas, sin reemplazarlo.
          </p>
          {draft.candidates.length === 0 && (
            <div className="warning" role="alert">
              <p style={{ margin: 0 }}>Claude no devolvió puestos ni estudios esta vez. Suele resolverse leyéndolo de nuevo.</p>
              <button className="btn" style={{ marginTop: 8 }} onClick={() => { setDraft(null); void analyze(); }}>Leer de nuevo</button>
            </div>
          )}
          {draft.candidates.length > 0 && (
            <div className="card" style={{ margin: "8px 0" }}>
              {demo && (
                <label className="import-row">
                  <input type="checkbox" checked={removeDemo} onChange={() => setRemoveDemo((v) => !v)} />
                  <span>
                    <b>Quitar los datos de ejemplo</b>
                    <span className="import-detail muted small">Borra la experiencia y el contacto de Alex Rivera que trae la demo. Tus perfiles quedan.</span>
                  </span>
                </label>
              )}
              <label className="import-row">
                <input type="checkbox" checked={replacePersonal} onChange={() => setUsePersonal(!replacePersonal)} />
                <span>
                  <b>Usar mis datos personales de este CV</b>
                  <span className="import-detail muted small">Reemplaza nombre, correo, teléfono, enlaces, titular y resumen. Tu nombre, teléfono, correo y enlaces se leen en tu dispositivo y no viajan a la IA.</span>
                </span>
              </label>
            </div>
          )}
          {foundPhoto && (
            <label className="import-row">
              <input type="checkbox" checked={takePhoto} onChange={() => setUsePhoto(!takePhoto)} />
              <img src={foundPhoto} alt="Foto encontrada en tu CV" width={48} height={48} style={{ borderRadius: 6, objectFit: "cover" }} />
              <span>
                <b>Guardar la foto de este CV en mi banco de fotos</b>
                <span className="import-detail muted small">
                  {hadPhoto ? "Tu foto actual no cambia: la nueva queda guardada para que la elijas cuando quieras. " : "Será tu foto predeterminada. "}La encontré en el archivo, se queda en tu dispositivo y nunca se envía a la IA.
                </span>
              </span>
            </label>
          )}
          {(Object.keys(SECTION_LABEL) as CandidateSection[]).map((section) => {
            const found = draft.candidates.filter((c) => c.section === section);
            if (!found.length) return null;
            return (
              <section key={section}>
                <h3>{SECTION_LABEL[section]} ({found.length})</h3>
                {found.map((c) => (
                  <label key={c.key} className="import-row">
                    <input type="checkbox" checked={ticked.has(c.key)} onChange={() => toggle(c.key)} />
                    <span>
                      <b>{c.title}</b>
                      {c.detail && <span className="import-detail muted small">{c.detail}</span>}
                      {c.unverified.length > 0 && (
                        <span className="warning">No está en tu CV: {c.unverified.join(", ")}</span>
                      )}
                    </span>
                  </label>
                ))}
              </section>
            );
          })}
          <div className="row" style={{ marginTop: 12 }}>
            <button className="btn primary" disabled={!ticked.size} onClick={() => void save()}>
              Agregar {ticked.size} a mi experiencia
            </button>
            <button className="btn" onClick={() => setDraft(null)}>Volver</button>
          </div>
        </>
      )}
    </Modal>
  );
}
