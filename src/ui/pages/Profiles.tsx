import { useState } from "react";
import { ask } from "../dialog";
import { ImportCv } from "../components/ImportCv";
import { ImportUndo } from "../components/ImportUndo";
import { EnglishCv } from "../components/EnglishCv";
import { englishCopy, missingTranslations } from "../../core/i18n/english";
import { ProfileStyles, SummaryWriter } from "../components/WritingStyles";
import { useApp } from "../../state/store";
import { Field, ListField, Modal, PaperPreview, splitList } from "../components/shared";
import { countedJobs, monthsOf, wholeYears } from "../../core/match/years";
import { buildResume, orderedSections } from "../../core/tailor/buildResume";
import { id, ProfileSchema, type Profile, type SectionId } from "../../core/domain/model";

const SECTION_LABEL: Record<SectionId, string> = {
  summary: "Resumen", skills: "Habilidades", experience: "Experiencia", projects: "Proyectos",
  education: "Educación", certifications: "Certificaciones", courses: "Cursos",
  activities: "Práctica y comunidad", languages: "Idiomas", interests: "Intereses",
};

export function ProfilesPage({ onOpenSettings }: { onOpenSettings: () => void }) {
  const profiles = useApp((s) => s.profiles);
  const base = useApp((s) => s.base);
  const saveProfile = useApp((s) => s.saveProfile);
  const removeProfile = useApp((s) => s.removeProfile);
  const [editing, setEditing] = useState<Profile | null>(null);
  const [previewing, setPreviewing] = useState<Profile | null>(null);
  const [fromCv, setFromCv] = useState(false);
  const describeLastImport = useApp((s) => s.describeLastImport);
  const [translating, setTranslating] = useState(false);
  /** Texts an English CV would still show in Spanish. */
  const untranslated = missingTranslations(base, profiles).length;
  const hasEnglish = profiles.some((p) => p.rules.language === "en");

  /** One click to an English CV: copy the profile, then review the translations it needs. */
  const makeEnglish = async (p: Profile) => {
    const copy = englishCopy(p, id(), Date.now());
    await saveProfile(copy);
    setTranslating(true);
  };

  const newProfile = () =>
    setEditing(ProfileSchema.parse({ id: id(), name: "", createdAt: Date.now(), updatedAt: Date.now() }));

  return (
    <div>
      <div className="spread" style={{ marginBottom: 10 }}>
        <h1>Perfiles</h1>
        <div className="row">
          <button className="btn" onClick={() => setFromCv(true)}>+ Nuevo perfil desde un CV</button>
          <button className="btn primary" onClick={newProfile}>+ Nuevo perfil</button>
        </div>
      </div>
      <ImportUndo />
      {hasEnglish && untranslated > 0 && (
        <div className="notice spread" role="status">
          <span>Tus CVs en inglés todavía muestran {untranslated} textos en español.</span>
          <button className="btn" onClick={() => setTranslating(true)}>Traducir</button>
        </div>
      )}
      {translating && <EnglishCv onClose={() => setTranslating(false)} />}
      <p className="muted small">Un perfil no es un documento: es una configuración sobre tu experiencia. Si la editas, todos los perfiles se actualizan.</p>

      {profiles.length === 0 && (
        <div className="empty card">
          
          <p className="muted">Crea perfiles como “QA”, “QA + SQL” o “Ciberseguridad”, cada uno con sus propias reglas de idioma, tono y prioridades.</p>
        </div>
      )}

      {profiles.map((p) => (
        <div key={p.id} className="card spread">
          <div>
            <b>{p.name}</b>
            <div className="muted small">
              {p.rules.language === "es" ? "Español" : "English"} · {p.rules.maxPages} pág · tono {p.rules.tone}
              {p.overrides.length > 0 ? ` · ${p.overrides.length} ajustes propios` : ""}
            </div>
            {p.description && <div className="small">{p.description}</div>}
          </div>
          <div className="row">
            <button className="btn ghost" onClick={() => setPreviewing(p)}>Vista</button>
            {p.rules.language === "es"
              ? <button className="btn ghost" title="Crea una copia de este perfil con el CV en inglés" onClick={() => void makeEnglish(p)}>Versión en inglés</button>
              : <button className="btn ghost" onClick={() => setTranslating(true)}>Traducciones{untranslated ? ` (${untranslated} sin traducir)` : ""}</button>}
            <button className="btn ghost" onClick={() => setEditing(structuredClone(p))}>Editar</button>
            <button className="btn ghost danger" onClick={() => { void ask(`¿Eliminar el perfil “${p.name}”? Sus versiones guardadas también se eliminarán.`).then((ok) => { if (ok) void removeProfile(p.id); }); }}>Eliminar</button>
          </div>
        </div>
      ))}

      {fromCv && (
        <ImportCv startAsNewProfile onOpenSettings={onOpenSettings} onClose={() => setFromCv(false)}
          onImported={({ added, merged, profileName }) => { setFromCv(false); describeLastImport(`Listo: perfil «${profileName ?? ""}» con ${added} nuevas${merged ? ` y ${merged} completadas` : ""}.`); }} />
      )}
      {editing && (
        <ProfileEditor
          profile={editing}
          onSave={(p) => { void saveProfile(p); setEditing(null); }}
          onClose={() => setEditing(null)}
        />
      )}
      {previewing && (
        <Modal title={`Vista previa · ${previewing.name}`} onClose={() => setPreviewing(null)}>
          <PaperPreview s={buildResume(base, previewing)} />
        </Modal>
      )}
    </div>
  );
}

function ProfileEditor(props: { profile: Profile; onSave: (p: Profile) => void; onClose: () => void }) {
  const base = useApp((s) => s.base);
  const [p, setP] = useState<Profile>(props.profile);
  const setRules = (patch: Partial<Profile["rules"]>) => setP({ ...p, rules: { ...p.rules, ...patch } });

  const move = (sectionId: SectionId, dir: -1 | 1) => {
    const order = orderedSections(p.rules.sectionOrder);
    const i = order.indexOf(sectionId);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= order.length) return;
    [order[i], order[j]] = [order[j], order[i]];
    setRules({ sectionOrder: order });
  };

  const toggleHidden = (sectionId: SectionId) =>
    setRules({
      hiddenSections: p.rules.hiddenSections.includes(sectionId)
        ? p.rules.hiddenSections.filter((x) => x !== sectionId)
        : [...p.rules.hiddenSections, sectionId],
    });

  const toggleItem = (itemId: string) => {
    const existing = p.overrides.find((o) => o.itemId === itemId);
    setP({
      ...p,
      overrides: existing
        ? p.overrides.map((o) => (o.itemId === itemId ? { ...o, include: !o.include } : o))
        : [...p.overrides, { itemId, include: false, textOverride: "" }],
    });
  };
  const isIncluded = (itemId: string) => p.overrides.find((o) => o.itemId === itemId)?.include ?? true;

  return (
    <Modal title={p.name ? `Perfil · ${p.name}` : "Nuevo perfil"} onClose={props.onClose}>
      <Field label="Nombre" value={p.name} onChange={(v) => setP({ ...p, name: v })} placeholder="QA + SQL" />
      <Field label="Descripción" value={p.description} onChange={(v) => setP({ ...p, description: v })} />

      <div className="row">
        <label className="field" style={{ flex: 1 }}><span>Idioma del CV</span>
          <select value={p.rules.language} onChange={(e) => setRules({ language: e.target.value as "es" | "en" })}>
            <option value="es">Español</option><option value="en">English</option>
          </select>
        </label>
        <label className="field" style={{ flex: 1 }}><span>Longitud máx.</span>
          <select value={p.rules.maxPages} onChange={(e) => setRules({ maxPages: Number(e.target.value) })}>
            <option value={1}>1 página</option><option value={2}>2 páginas</option><option value={3}>3 páginas</option>
          </select>
        </label>
      </div>
      <div className="row">
        <label className="field" style={{ flex: 1 }}><span>Tono</span>
          <select value={p.rules.tone} onChange={(e) => setRules({ tone: e.target.value as Profile["rules"]["tone"] })}>
            <option value="formal">Formal</option><option value="neutral">Neutral</option><option value="warm">Cercano</option>
          </select>
        </label>
        <label className="field" style={{ flex: 1 }}><span>Creatividad de la IA</span>
          <select value={p.rules.creativity} onChange={(e) => setRules({ creativity: Number(e.target.value) })}>
            <option value={0}>0 · Solo reordenar</option>
            <option value={1}>1 · Reformulación ligera</option>
            <option value={2}>2 · Reformulación libre</option>
          </select>
        </label>
      </div>
      <div className="row">
        <label className="field" style={{ flex: 1 }}><span>Máx. cambios automáticos</span>
          <input type="number" min={1} max={30} value={p.rules.maxAutoChanges}
            onChange={(e) => setRules({ maxAutoChanges: Math.max(1, Math.min(30, Number(e.target.value) || 12)) })} />
        </label>
        <label className="field" style={{ flex: 1 }}><span>Formato ATS</span>
          <select value={p.rules.atsFormat} onChange={(e) => setRules({ atsFormat: e.target.value as "strict" | "standard" })}>
            <option value="standard">Estándar</option><option value="strict">Estricto</option>
          </select>
        </label>
      </div>
      <ListField label="Prioridad de habilidades (separadas por coma, en orden)" initial={p.rules.skillPriority}
        format={(list) => list.join(", ")} parse={splitList(",")}
        onChange={(skillPriority) => setRules({ skillPriority })} />
      <ListField label="Palabras prohibidas (separadas por coma)" initial={p.rules.forbiddenWords}
        format={(list) => list.join(", ")} parse={splitList(",")}
        onChange={(forbiddenWords) => setRules({ forbiddenWords })} />
      <Field label="Titular propio del perfil (vacío = usar el de tu experiencia)"
        placeholder="Ej: Junior Cybersecurity Analyst | QA Analyst"
        value={p.rules.headlineOverride} onChange={(v) => setRules({ headlineOverride: v })} />
      <Field label="Resumen profesional propio (vacío = usar el de tu experiencia)" textarea
        value={p.rules.summaryOverride} onChange={(v) => setRules({ summaryOverride: v })} />
      <SummaryWriter profile={p} onAccept={(summaryOverride) => setRules({ summaryOverride })} />
      <ProfileStyles profile={p} onChange={(styles) => setP({ ...p, styles })} />

      <h3 style={{ marginTop: 12 }}>Orden y visibilidad de secciones</h3>
      {orderedSections(p.rules.sectionOrder).map((sec) => (
        <div key={sec} className="spread" style={{ padding: "4px 0" }}>
          <span style={{ opacity: p.rules.hiddenSections.includes(sec) ? 0.4 : 1 }}>
            {SECTION_LABEL[sec]}
          </span>
          <span className="row">
            <button className="btn ghost" onClick={() => move(sec, -1)} aria-label="Subir">↑</button>
            <button className="btn ghost" onClick={() => move(sec, 1)} aria-label="Bajar">↓</button>
            <button className="btn ghost" onClick={() => toggleHidden(sec)}>
              {p.rules.hiddenSections.includes(sec) ? "Mostrar" : "Ocultar"}
            </button>
          </span>
        </div>
      ))}

      {base.experiences.length > 0 && (
        <>
          <CountedJobs profile={p} onChange={(countedExperiences) => setP({ ...p, countedExperiences })} />
          <h3 style={{ marginTop: 12 }}>Experiencias en este perfil</h3>
          <p className="muted small">Puedes darle a cada experiencia un texto propio para este perfil sin modificar el original (vacío = usar el original).</p>
          {base.experiences.map((e) => {
            const override = p.overrides.find((o) => o.itemId === e.id);
            return (
              <div key={e.id} style={{ padding: "4px 0" }}>
                <label className="row" style={{ cursor: "pointer" }}>
                  <input type="checkbox" style={{ width: "auto" }} checked={isIncluded(e.id)} onChange={() => toggleItem(e.id)} />
                  <span className="small">{e.role} — {e.company}</span>
                </label>
                {isIncluded(e.id) && (
                  <textarea
                    style={{ minHeight: 44, marginTop: 4 }}
                    placeholder={`Texto propio del perfil (vacío = base): ${e.summary.slice(0, 60)}…`}
                    value={override?.textOverride ?? ""}
                    onChange={(ev) => setP({
                      ...p,
                      overrides: override
                        ? p.overrides.map((o) => (o.itemId === e.id ? { ...o, textOverride: ev.target.value } : o))
                        : [...p.overrides, { itemId: e.id, include: true, textOverride: ev.target.value }],
                    })}
                  />
                )}
              </div>
            );
          })}
        </>
      )}

      <button className="btn primary block" style={{ marginTop: 14 }} disabled={!p.name.trim()}
        onClick={() => props.onSave(p)}>
        Guardar perfil
      </button>
    </Modal>
  );
}

/** Which jobs add years in this profile's field: guessed from their names until the person says. */
function CountedJobs({ profile, onChange }: { profile: Profile; onChange: (ids: string[]) => void }) {
  const base = useApp((s) => s.base);
  const { jobs, confirmed } = countedJobs(base, profile);
  const ids = new Set(jobs.map((j) => j.id));
  const years = wholeYears(monthsOf(jobs, new Date()));
  return (
    <>
      <h3 style={{ marginTop: 12 }}>Años de experiencia en este rubro: {years}</h3>
      <p className="muted small">
        {confirmed ? "Cuento los trabajos que marcaste." : "Los elegí por el nombre del perfil. Corrígelos si hace falta: con esto se comparan los años que piden los avisos."}
      </p>
      {base.experiences.map((e) => (
        <label key={e.id} className="row" style={{ cursor: "pointer", padding: "2px 0" }}>
          <input type="checkbox" style={{ width: "auto" }} checked={ids.has(e.id)}
            onChange={(ev) => onChange(ev.target.checked ? [...ids, e.id] : [...ids].filter((x) => x !== e.id))} />
          <span className="small">{e.role} — {e.company}{e.endUnknown ? " (falta la fecha de fin, no suma)" : ""}</span>
        </label>
      ))}
    </>
  );
}
