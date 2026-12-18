import { useMemo, useRef, useState } from "react";
import { useApp } from "../../state/store";
import { Field, Modal } from "./shared";
import { docxToText } from "../../core/import/docxText";
import { pdfToText } from "../../core/import/pdfText";
import { photoFromCvFile } from "../photoImage";
import {
  buildDraft, extractContact, guessName, looksScrambled, redactCvText,
  type CandidateSection, type ImportDraft,
} from "../../core/import/cvImport";
import { extractCv, judgeDuplicates } from "../../core/tailor/pipeline";
import { applyImport, defaultDecisions, matchCandidates, type Decision, type Destination, type ImportResult, type Match } from "../../core/import/importPlan";
import { duplicatePairs, refineMatches } from "../../core/import/duplicates";
import { isAIReady } from "../../core/ai/providers";
import { id, ProfileSchema } from "../../core/domain/model";
import { hasDemoData, stripDemoData } from "../../core/demo/demoData";

const SECTION_LABEL: Record<CandidateSection, string> = {
  experiences: "Experiencia", projects: "Proyectos", education: "Educación", courses: "Cursos",
  certifications: "Certificaciones", activities: "Práctica y comunidad", languages: "Idiomas",
  skills: "Habilidades",
};

/** What is proposed before the person looks; an entry the CV does not back starts omitted. */
function startingDecisions(draft: ImportDraft, matches: Map<string, Match>): Map<string, Decision> {
  const decisions = defaultDecisions(matches);
  for (const c of draft.candidates) if (c.unverified.length && decisions.get(c.key) === "add") decisions.set(c.key, "skip");
  return decisions;
}

const STATUS_LABEL = { new: "Nueva", same: "Ya la tienes", similar: "Parecida a una que tienes" } as const;

/** The PDF library is heavy: it is downloaded only when a PDF is chosen. */
async function readPdf(data: ArrayBuffer): Promise<string> {
  const [pdfjs, worker] = await Promise.all([
    import("pdfjs-dist"), import("pdfjs-dist/build/pdf.worker.min.mjs?url"),
  ]);
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  return pdfToText(data, pdfjs);
}

/** Paste or upload a CV, check what was understood, add what you tick. */
export function ImportCv({ onClose, onImported, onOpenSettings, startAsNewProfile }: {
  onClose: () => void; onImported: (done: { added: number; merged: number; profileName?: string }) => void;
  onOpenSettings: () => void; startAsNewProfile?: boolean;
}) {
  const settings = useApp((s) => s.settings);
  const [text, setText] = useState("");
  const [name, setName] = useState<string | null>(null);
  const [draft, setDraft] = useState<ImportDraft | null>(null);
  const [matches, setMatches] = useState<Map<string, Match>>(new Map());
  const [decisions, setDecisions] = useState<Map<string, Decision>>(new Map());
  const profiles = useApp((s) => s.profiles);
  const [destKind, setDestKind] = useState<Destination["kind"]>(startAsNewProfile ? "new-profile" : "general");
  const [profileId, setProfileId] = useState("");
  const [newName, setNewName] = useState("");
  const [onlyThis, setOnlyThis] = useState(true);
  const [judging, setJudging] = useState(false);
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
      let found = matchCandidates(useApp.getState().base, next.candidates);
      setDraft(next);
      setMatches(found);
      setDecisions(startingDecisions(next, found));
      // The doubtful ones (resembling something saved) get a second opinion, titles only.
      const pairs = duplicatePairs(next.candidates, found);
      if (pairs.length && aiReady) {
        setJudging(true);
        try {
          found = refineMatches(found, await judgeDuplicates(pairs, settings, controller.signal));
          setMatches(found);
          setDecisions(startingDecisions(next, found));
        } finally { setJudging(false); }
      }
    } catch (e) {
      if (!controller.signal.aborted) setError(e instanceof Error ? e.message : "No se pudo leer el CV.");
    } finally {
      setBusy(false);
    }
  };

  const chosenProfile = destKind === "profile" ? profileId || profiles[0]?.id || "" : "";
  const destination = (): Destination =>
    destKind === "profile" ? { kind: "profile", profileId: chosenProfile }
    : destKind === "new-profile" ? { kind: "new-profile", name: newName || (fullName ? `Perfil de ${fullName.split(" ")[0]}` : "Perfil nuevo"), onlyThis }
    : { kind: "general" };
  const counts = useMemo(() => {
    let add = 0, merge = 0;
    for (const d of decisions.values()) { if (d === "add") add++; else if (d === "merge") merge++; }
    return { add, merge };
  }, [decisions]);

  const save = async () => {
    if (!draft) return;
    const { base: current, profiles: saved, commitImport, saveProfile } = useApp.getState();
    const base = demo && removeDemo && destKind === "general" ? stripDemoData(current) : current;
    const result: ImportResult = applyImport(base, saved, draft, {
      decisions, destination: destination(), replacePersonal,
      photo: foundPhoto && takePhoto ? foundPhoto : undefined, photoAsDefault: !hadPhoto,
    });
    await commitImport(result, "Antes de importar un CV");
    // A profile is the other thing needed to tailor; create one so the next
    // step is pasting a job posting.
    if (!saved.length && !result.profiles.length) {
      await saveProfile(ProfileSchema.parse({ id: id(), name: "General", createdAt: Date.now(), updatedAt: Date.now() }));
    }
    onImported({ added: result.added, merged: result.merged, profileName: result.profiles.find((p) => p.id === result.newProfileId)?.name });
  };

  const setDecision = (key: string, value: Decision) => setDecisions((current) => new Map(current).set(key, value));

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
            Nada de lo que ya tienes se borra ni se reemplaza. Elige qué hacer con cada entrada: agregarla,
            completar la que ya tienes o dejarla afuera. Lo que no coincide con tu CV empieza afuera.
            Antes de guardar se hace una copia, y al terminar podrás deshacerlo.
          </p>
          {judging && <p className="muted small" role="status">Revisando cuáles ya tienes…</p>}
          <div className="card" style={{ margin: "8px 0" }}>
            <b>¿A dónde lo agrego?</b>
            <label className="import-row">
              <input type="radio" name="dest" checked={destKind === "general"} onChange={() => setDestKind("general")} />
              <span><b>A mi perfil general</b><span className="import-detail muted small">Pasa a ser parte de toda tu experiencia; todos los perfiles pueden usarlo.</span></span>
            </label>
            {profiles.length > 0 && (
              <label className="import-row">
                <input type="radio" name="dest" checked={destKind === "profile"} onChange={() => setDestKind("profile")} />
                <span>
                  <b>Solo a un perfil</b>
                  <span className="import-detail muted small">Lo nuevo aparece únicamente en ese perfil; en los demás queda oculto.</span>
                  {destKind === "profile" && (
                    <select aria-label="Perfil" value={chosenProfile} onChange={(e) => setProfileId(e.target.value)}>
                      {profiles.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                    </select>
                  )}
                </span>
              </label>
            )}
            <label className="import-row">
              <input type="radio" name="dest" checked={destKind === "new-profile"} onChange={() => setDestKind("new-profile")} />
              <span>
                <b>A un perfil nuevo</b>
                {destKind === "new-profile" && (
                  <>
                    <input aria-label="Nombre del perfil nuevo" placeholder="Nombre, por ejemplo «Ciberseguridad»" value={newName} onChange={(e) => setNewName(e.target.value)} />
                    <label className="check">
                      <input type="checkbox" checked={onlyThis} onChange={() => setOnlyThis((v) => !v)} />
                      <span>Que use solo lo de este CV <span className="muted small">· si lo desmarcas, también ve el resto de tu experiencia</span></span>
                    </label>
                  </>
                )}
              </span>
            </label>
          </div>
          {draft.candidates.length === 0 && (
            <div className="warning" role="alert">
              <p style={{ margin: 0 }}>Claude no devolvió puestos ni estudios esta vez. Suele resolverse leyéndolo de nuevo.</p>
              <button className="btn" style={{ marginTop: 8 }} onClick={() => { setDraft(null); void analyze(); }}>Leer de nuevo</button>
            </div>
          )}
          {draft.candidates.length > 0 && (
            <div className="card" style={{ margin: "8px 0" }}>
              {demo && destKind === "general" && (
                <label className="import-row">
                  <input type="checkbox" checked={removeDemo} onChange={() => setRemoveDemo((v) => !v)} />
                  <span>
                    <b>Quitar los datos de ejemplo</b>
                    <span className="import-detail muted small">Borra la experiencia y el contacto de Alex Rivera que trae la demo. Tus perfiles quedan.</span>
                  </span>
                </label>
              )}
              {destKind === "general" && <label className="import-row">
                <input type="checkbox" checked={replacePersonal} onChange={() => setUsePersonal(!replacePersonal)} />
                <span>
                  <b>Usar mis datos personales de este CV</b>
                  <span className="import-detail muted small">Reemplaza nombre, correo, teléfono, enlaces, titular y resumen. Tu nombre, teléfono, correo y enlaces se leen en tu dispositivo y no viajan a la IA.</span>
                </span>
              </label>}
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
                {found.map((c) => {
                  const m = matches.get(c.key) ?? { status: "new" as const };
                  return (
                    <div key={c.key} className="import-row">
                      <span style={{ flex: 1 }}>
                        <b>{c.title}</b>{" "}
                        <span className={m.status === "new" ? "muted small" : "small"}>· {STATUS_LABEL[m.status]}</span>
                        {m.existingTitle && m.status !== "new" && <span className="import-detail muted small">Tienes: {m.existingTitle}</span>}
                        {c.detail && <span className="import-detail muted small">{c.detail}</span>}
                        {c.unverified.length > 0 && (
                          <span className="warning">No está en tu CV: {c.unverified.join(", ")}</span>
                        )}
                      </span>
                      <select aria-label={`Qué hacer con ${c.title}`} value={decisions.get(c.key) ?? "skip"}
                        onChange={(e) => setDecision(c.key, e.target.value as Decision)}>
                        <option value="add">Agregar como nueva</option>
                        {m.existingId && <option value="merge">Completar la que tengo</option>}
                        <option value="skip">Dejar afuera</option>
                      </select>
                    </div>
                  );
                })}
              </section>
            );
          })}
          <div className="row" style={{ marginTop: 12 }}>
            <button className="btn primary" disabled={!counts.add && !counts.merge && !(foundPhoto && takePhoto)} onClick={() => void save()}>
              {counts.add} nuevas{counts.merge ? ` y ${counts.merge} por completar` : ""}: guardar
            </button>
            <button className="btn" onClick={() => setDraft(null)}>Volver</button>
          </div>
        </>
      )}
    </Modal>
  );
}
