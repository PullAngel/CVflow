import { useState, type ReactNode } from "react";
import { ask } from "../dialog";
import { useApp } from "../../state/store";
import { Field, ListField, Modal, splitList } from "../components/shared";
import { ImportCv } from "../components/ImportCv";
import { ImportUndo } from "../components/ImportUndo";
import { PhotoBank } from "../components/PhotoBank";
import { Completeness } from "../components/Completeness";
import { LimitsEditor } from "../components/Triage";
import { AnswerBankEditor } from "../components/AnswerBank";
import { EntityForm } from "../components/EntityForm";
import {
  activityFields, certificationFields, courseFields, educationFields,
  languageFields, projectFields, skillFields,
} from "./baseFields";
import {
  id, type Activity, type Certification, type Course, type Education, type Experience,
  type Language, type ProfessionalBase, type Project, type Skill,
} from "../../core/domain/model";

/** "Living Profile": after adding an item, ask which profiles should include it. */
interface Pending { itemIds: string[]; label: string }

/** Replace by id when it exists (edit), append when it does not (add). */
const upsert = <T extends { id: string }>(list: T[], item: T): T[] =>
  list.some((x) => x.id === item.id) ? list.map((x) => (x.id === item.id ? item : x)) : [...list, item];

export function BasePage({ startImport, onImportClosed, onOpenSettings }: {
  startImport: boolean; onImportClosed: () => void; onOpenSettings: () => void;
}) {
  const [importing, setImporting] = useState(startImport);
  const [imports, setImports] = useState(0);
  const base = useApp((s) => s.base);
  const setBase = useApp((s) => s.setBase);
  const profiles = useApp((s) => s.profiles);
  const saveProfile = useApp((s) => s.saveProfile);
  const [pending, setPending] = useState<Pending | null>(null);

  const describeLastImport = useApp((s) => s.describeLastImport);

  const save = (patch: Partial<ProfessionalBase>) => void setBase({ ...base, ...patch });

  /** Add item + trigger Living Profile dialog when profiles exist. */
  const added = (itemIds: string[], label: string) => {
    if (profiles.length > 0) setPending({ itemIds, label });
  };

  return (
    <div>
      <div className="spread">
        <h1>Mi experiencia</h1>
        <button className="btn primary" onClick={() => setImporting(true)}>Importar CV</button>
      </div>
      <p className="muted small">Tu única fuente de verdad. Todos los perfiles, CVs y cartas se generan desde aquí. Se guarda solo en este dispositivo.</p>

      {/* The list fields hold their own text, so they must remount after an undo. */}
      <ImportUndo onUndone={() => setImports((n) => n + 1)} />
      {importing && (
        <ImportCv
          onClose={() => { setImporting(false); onImportClosed(); }}
          onOpenSettings={onOpenSettings}
          onImported={({ added, merged, profileName }) => {
            setImporting(false);
            onImportClosed();
            // The list fields hold their own text, so they must remount.
            setImports((n) => n + 1);
            describeLastImport(`Listo: ${added} nuevas${merged ? ` y ${merged} completadas` : ""}${profileName ? `, en el perfil «${profileName}»` : ""}. Revísalas y después pega una oferta en Adaptar.`);
          }}
        />
      )}

      <Completeness />

      <PersonalSection key={`personal-${imports}`} />
      <ExperienceSection onAdded={added} />
      <SimpleListSection<Skill>
        title={`Habilidades (${base.skills.length})`}
        items={base.skills}
        render={(s) => <><b>{s.name}{s.learning ? " (en formación)" : ""}</b> <span className="muted small">{s.group ? `${s.group} · ` : ""}{s.category}{s.level ? ` · ${s.level}` : ""}{s.years ? ` · ${s.years} años` : ""}</span></>}
                form={(close, initial) => (
          <EntityForm<Skill>
            fields={skillFields}
            initial={initial}
            defaults={{ category: "technical", tags: [], group: "", aliases: [] }}
            onCancel={close}
            onSave={(s) => { save({ skills: upsert(base.skills, s) }); if (!initial) added([s.id], s.name); close(); }}
          />
        )}
        onDelete={(itemId) => save({ skills: base.skills.filter((x) => x.id !== itemId) })}
      />
      <SimpleListSection<Project>
        title={`Proyectos (${base.projects.length})`}
        items={base.projects}
        render={(p) => <><b>{p.name}</b> <span className="muted small">{p.technologies.join(", ")}</span><div className="small">{p.description}</div></>}
                form={(close, initial) => (
          <EntityForm<Project>
            fields={projectFields}
            initial={initial}
            defaults={{ role: "", url: "", description: "", technologies: [], tags: [] }}
            onCancel={close}
            onSave={(p) => { save({ projects: upsert(base.projects, p) }); if (!initial) added([p.id], p.name); close(); }}
          />
        )}
        onDelete={(itemId) => save({ projects: base.projects.filter((x) => x.id !== itemId) })}
      />
      <SimpleListSection<Education>
        title={`Educación (${base.education.length})`}
        items={base.education}
        render={(e) => <><b>{e.degree}</b> <span className="muted small">{e.institution}</span></>}
                form={(close, initial) => (
          <EntityForm<Education>
            fields={educationFields}
            initial={initial}
            defaults={{ field: "", notes: "", endDate: null, status: "" }}
            onCancel={close}
            onSave={(e) => { save({ education: upsert(base.education, e) }); if (!initial) added([e.id], e.degree); close(); }}
          />
        )}
        onDelete={(itemId) => save({ education: base.education.filter((x) => x.id !== itemId) })}
      />
      <SimpleListSection<Course>
        title={`Cursos (${base.courses.length})`}
        items={base.courses}
        render={(c) => <><b>{c.name}</b> <span className="muted small">{c.provider} {c.year}</span></>}
                form={(close, initial) => (
          <EntityForm<Course>
            fields={courseFields}
            initial={initial}
            defaults={{ url: "", tags: [] }}
            onCancel={close}
            onSave={(c) => { save({ courses: upsert(base.courses, c) }); if (!initial) added([c.id], c.name); close(); }}
          />
        )}
        onDelete={(itemId) => save({ courses: base.courses.filter((x) => x.id !== itemId) })}
      />
      <SimpleListSection<Certification>
        title={`Certificaciones (${base.certifications.length})`}
        items={base.certifications}
        render={(c) => <><b>{c.name}</b> <span className="muted small">{c.issuer} {c.year}</span></>}
                form={(close, initial) => (
          <EntityForm<Certification>
            fields={certificationFields}
            initial={initial}
            defaults={{ credentialId: "", url: "", tags: [] }}
            onCancel={close}
            onSave={(c) => { save({ certifications: upsert(base.certifications, c) }); if (!initial) added([c.id], c.name); close(); }}
          />
        )}
        onDelete={(itemId) => save({ certifications: base.certifications.filter((x) => x.id !== itemId) })}
      />
      <SimpleListSection<Activity>
        title={`Práctica y comunidad (${base.activities.length})`}
        items={base.activities}
        render={(a) => <><b>{a.name}</b> <span className="muted small">{a.year}</span><div className="small">{a.detail}</div></>}
        form={(close, initial) => (
          <EntityForm<Activity>
            fields={activityFields}
            initial={initial}
            defaults={{ detail: "", year: "", url: "" }}
            onCancel={close}
            onSave={(a) => { save({ activities: upsert(base.activities, a) }); if (!initial) added([a.id], a.name); close(); }}
          />
        )}
        onDelete={(itemId) => save({ activities: base.activities.filter((x) => x.id !== itemId) })}
      />
      <SimpleListSection<Language>
        title={`Idiomas (${base.languages.length})`}
        items={base.languages}
        render={(l) => <><b>{l.name}</b> <span className="muted small">{l.cefr || l.level || "falta el nivel"}</span></>}
                form={(close, initial) => (
          <EntityForm<Language>
            fields={languageFields}
            initial={initial}
            defaults={{ level: "", cefr: "", certification: "" }}
            onCancel={close}
            onSave={(item) => { save({ languages: upsert(base.languages, item) }); close(); }}
          />
        )}
        onDelete={(itemId) => save({ languages: base.languages.filter((x) => x.id !== itemId) })}
      />
      <Confirmed />
      <OtherSection key={`other-${imports}`} />
      <AnswerBankEditor />
      <LimitsEditor />

      {pending && (
        <LivingProfileDialog
          label={pending.label}
          onDone={(excludedProfileIds) => {
            for (const profileId of excludedProfileIds) {
              const profile = profiles.find((p) => p.id === profileId);
              if (!profile) continue;
              void saveProfile({
                ...profile,
                overrides: [
                  ...profile.overrides,
                  ...pending.itemIds.map((itemId) => ({ itemId, include: false, textOverride: "" })),
                ],
              });
            }
            setPending(null);
          }}
        />
      )}
    </div>
  );
}

/* ---------------------------- Living Profile modal -------------------------- */

function LivingProfileDialog(props: { label: string; onDone: (excludedProfileIds: string[]) => void }) {
  const profiles = useApp((s) => s.profiles);
  const [checked, setChecked] = useState<Record<string, boolean>>(
    Object.fromEntries(profiles.map((p) => [p.id, true])),
  );
  return (
    <Modal title="¿En qué perfiles incluirlo?" onClose={() => props.onDone([])}>
      <p className="muted small">Agregaste “{props.label}”. Elige los perfiles donde aparecerá. Nada se modifica sin tu autorización.</p>
      {profiles.map((p) => (
        <label key={p.id} className="row" style={{ padding: "6px 0", cursor: "pointer" }}>
          <input type="checkbox" style={{ width: "auto" }} checked={checked[p.id]}
            onChange={(e) => setChecked({ ...checked, [p.id]: e.target.checked })} />
          <span>{p.name}</span>
        </label>
      ))}
      <button className="btn primary block" style={{ marginTop: 10 }}
        onClick={() => props.onDone(profiles.filter((p) => !checked[p.id]).map((p) => p.id))}>
        Confirmar
      </button>
    </Modal>
  );
}

/* ------------------------------- sub-sections ------------------------------- */

/** A bare URL is a valid line too: the label comes from the site. */
function parseLinks(text: string): ProfessionalBase["personal"]["links"] {
  return splitList("\n")(text).map((line) => {
    const [first, second] = line.split("|").map((x) => x.trim());
    const url = second ?? first;
    const kind: ProfessionalBase["personal"]["links"][number]["kind"] =
      /linkedin/i.test(url) ? "linkedin" : /github/i.test(url) ? "github" : "other";
    const label = second !== undefined ? first : kind === "other" ? "Web" : kind === "github" ? "GitHub" : "LinkedIn";
    return { id: id(), label, url, kind };
  }).filter((l) => l.url);
}

/** The photo for the CV: picked here, kept on the device, written only into the exported file. */
function PersonalSection() {
  const base = useApp((s) => s.base);
  const setBase = useApp((s) => s.setBase);
  const p = base.personal;
  const set = (patch: Partial<typeof p>) => void setBase({ ...base, personal: { ...p, ...patch } });
  return (
    <details className="section" open>
      <summary>Información personal</summary>
      <div className="inner">
        <PhotoBank />
        <Field label="Nombre completo" value={p.fullName} onChange={(v) => set({ fullName: v })} />
        <Field label="Titular profesional" value={p.headline} onChange={(v) => set({ headline: v })} placeholder="QA Engineer · Automatización · SQL" />
        <Field label="Email" value={p.email} onChange={(v) => set({ email: v })} />
        <Field label="Teléfono (nunca se envía a la IA)" value={p.phone} onChange={(v) => set({ phone: v })} />
        <Field label="Ubicación" value={p.location} onChange={(v) => set({ location: v })} />
        <Field label="Resumen profesional por defecto" textarea value={p.summary} onChange={(v) => set({ summary: v })} />
        <ListField<ProfessionalBase["personal"]["links"][number]>
          label="Enlaces (uno por línea: Etiqueta | URL)"
          textarea
          initial={p.links}
          format={(links) => links.map((l) => `${l.label} | ${l.url}`).join("\n")}
          parse={parseLinks}
          onChange={(links) => set({ links })}
        />
      </div>
    </details>
  );
}

function ExperienceSection({ onAdded }: { onAdded: (itemIds: string[], label: string) => void }) {
  const base = useApp((s) => s.base);
  const setBase = useApp((s) => s.setBase);
  const [adding, setAdding] = useState(false);
  const [editingId, setEditingId] = useState("");

  return (
    <details className="section">
      <summary>Experiencia laboral ({base.experiences.length})</summary>
      <div className="inner">
        {base.experiences.map((e) => (
          <div key={e.id} className="card" style={{ marginBottom: 8 }}>
            {editingId === e.id ? (
              <ExperienceForm
                initial={e}
                onSave={(next) => {
                  void setBase({ ...base, experiences: base.experiences.map((x) => (x.id === e.id ? next : x)) });
                  setEditingId("");
                }}
              />
            ) : (
              <>
                <div className="spread">
                  <b>{e.role} — {e.company}</b>
                  <div className="row">
                    <button className="btn ghost" onClick={() => setEditingId(e.id)}>Editar</button>
                    <button className="btn ghost danger" onClick={() => { void ask(`¿Eliminar la experiencia «${e.role} — ${e.company}»?`).then((ok) => { if (ok) void setBase({ ...base, experiences: base.experiences.filter((x) => x.id !== e.id) }); }); }}>Eliminar</button>
                  </div>
                </div>
                <div className="muted small">{e.startDate} – {e.endUnknown ? "falta la fecha de fin" : e.endDate ?? "actual"}</div>
                {e.endUnknown && <div className="warning small">Tu CV no decía hasta cuándo. Mientras no lo confirmes, no suma años ni sale como actual. Toca Editar.</div>}
                <div className="small">{e.summary}</div>
              </>
            )}
          </div>
        ))}
        {adding ? (
          <ExperienceForm onSave={(e) => {
            void setBase({ ...base, experiences: [...base.experiences, e] });
            onAdded([e.id, ...e.achievements.map((a) => a.id)], `${e.role} — ${e.company}`);
            setAdding(false);
          }} />
        ) : (
          <button className="btn" onClick={() => setAdding(true)}>+ Agregar experiencia</button>
        )}
      </div>
    </details>
  );
}

function ExperienceForm(props: { initial?: Experience; onSave: (e: Experience) => void }) {
  const init = props.initial;
  const [role, setRole] = useState(init?.role ?? "");
  const [company, setCompany] = useState(init?.company ?? "");
  const [location, setLocation] = useState(init?.location ?? "");
  const [startDate, setStartDate] = useState(init?.startDate ?? "");
  const [endDate, setEndDate] = useState(init?.endDate ?? "");
  const [stillHere, setStillHere] = useState(!init?.endUnknown);
  const [summary, setSummary] = useState(init?.summary ?? "");
  const [achievements, setAchievements] = useState(init?.achievements.map((a) => a.text).join("\n") ?? "");
  const [technologies, setTechnologies] = useState(init?.technologies.join(", ") ?? "");

  return (
    <div>
      <Field label="Puesto" value={role} onChange={setRole} />
      <Field label="Empresa" value={company} onChange={setCompany} />
      <Field label="Ubicación" value={location} onChange={setLocation} />
      <div className="row">
        <div style={{ flex: 1 }}><Field label="Inicio (AAAA-MM)" value={startDate} onChange={setStartDate} placeholder="2023-03" /></div>
        <div style={{ flex: 1 }}><Field label="Fin (vacío = actual)" value={endDate} onChange={setEndDate} /></div>
      </div>
      {init?.endUnknown && !endDate.trim() && (
        <label className="check" style={{ marginBottom: 8 }}>
          <input type="checkbox" checked={stillHere} onChange={(e) => setStillHere(e.target.checked)} />
          <span>Sigo trabajando aquí</span>
        </label>
      )}
      <Field label="Descripción breve" textarea value={summary} onChange={setSummary} />
      <Field label="Logros cuantificables (uno por línea)" textarea value={achievements} onChange={setAchievements} />
      <Field label="Tecnologías (separadas por coma)" value={technologies} onChange={setTechnologies} />
      <button className="btn primary" disabled={!role || !company || !startDate}
        onClick={() => props.onSave({
          id: init?.id ?? id(), role, company, location, startDate,
          endDate: endDate.trim() || null, summary,
          ...(!endDate.trim() && !stillHere ? { endUnknown: true } : {}),
          achievements: achievements.split("\n").map((t) => t.trim()).filter(Boolean)
            .map((text, i) => ({ id: init?.achievements[i]?.id ?? id(), text, tags: [] })),
          technologies: technologies.split(",").map((t) => t.trim()).filter(Boolean),
          tags: init?.tags ?? [],
        })}>
        Guardar experiencia
      </button>
    </div>
  );
}

/* Generic collapsible list section with add + edit + delete. */
function SimpleListSection<T extends { id: string }>(props: {
  title: string; items: T[];
  render: (item: T) => ReactNode;
  /** Renders the form; `initial` present = editing that item. */
  form: (close: () => void, initial?: T) => ReactNode;
  onDelete: (itemId: string) => void;
}) {
  const [adding, setAdding] = useState(false);
  const [editingId, setEditingId] = useState("");
  return (
    <details className="section">
      <summary>{props.title}</summary>
      <div className="inner">
        {props.items.map((item) => (
          <div key={item.id} style={{ padding: "6px 0", borderBottom: "1px solid var(--border)" }}>
            {editingId === item.id ? props.form(() => setEditingId(""), item) : (
              <div className="spread">
                <div>{props.render(item)}</div>
                <span className="row">
                  <button className="btn ghost" onClick={() => { setEditingId(item.id); setAdding(false); }}>Editar</button>
                  <button className="btn ghost danger" aria-label="Eliminar" onClick={() => { void ask("¿Eliminar este elemento de tu experiencia?").then((ok) => { if (ok) props.onDelete(item.id); }); }}>✕</button>
                </span>
              </div>
            )}
          </div>
        ))}
        {adding ? props.form(() => setAdding(false)) : (
          <button className="btn" style={{ marginTop: 8 }} onClick={() => { setAdding(true); setEditingId(""); }}>+ Agregar</button>
        )}
      </div>
    </details>
  );
}







/** What the person confirmed while adapting a CV: visible, and theirs to take back. */
function Confirmed() {
  const base = useApp((s) => s.base);
  const setBase = useApp((s) => s.setBase);
  const list = base.equivalences ?? [];
  if (!list.length) return null;
  return (
    <details className="section">
      <summary>Lo que confirmaste ({list.length})</summary>
      <div className="inner">
        <p className="muted small">Otros nombres para cosas tuyas, que aceptaste al adaptar un CV. Si cambias o borras la línea en la que se apoyan, dejan de valer.</p>
        {list.map((q) => (
          <div key={q.id} className="spread" style={{ padding: "6px 0", borderBottom: "1px solid var(--border)" }}>
            <div><b>{q.term}</b><div className="muted small">Por tu línea: {q.source}</div></div>
            <button className="btn ghost danger" aria-label={`Quitar ${q.term}`}
              onClick={() => void setBase({ ...base, equivalences: list.filter((x) => x.id !== q.id) })}>Quitar</button>
          </div>
        ))}
      </div>
    </details>
  );
}

function OtherSection() {
  const base = useApp((s) => s.base);
  const setBase = useApp((s) => s.setBase);
  return (
    <details className="section">
      <summary>Otros datos</summary>
      <div className="inner">
        <ListField label="Intereses profesionales (separados por coma)" initial={base.interests}
          format={(list) => list.join(", ")} parse={splitList(",")}
          onChange={(interests) => void setBase({ ...base, interests })} />
        <Field label="Disponibilidad" value={base.availability} onChange={(v) => void setBase({ ...base, availability: v })} />
        <div className="row">
          <div style={{ flex: 2 }}><Field label="Expectativa salarial (nunca se envía a la IA)" value={base.salary.amount}
            onChange={(v) => void setBase({ ...base, salary: { ...base.salary, amount: v } })} /></div>
          <div style={{ flex: 1 }}><Field label="Moneda" value={base.salary.currency}
            onChange={(v) => void setBase({ ...base, salary: { ...base.salary, currency: v } })} /></div>
        </div>
        <Field label="Notas privadas (nunca se envían a la IA)" textarea value={base.notes}
          onChange={(v) => void setBase({ ...base, notes: v })} />
      </div>
    </details>
  );
}
