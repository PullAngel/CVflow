import { useEffect, useRef, useState } from "react";
import { useApp } from "../../state/store";
import { ask } from "../dialog";
import { Field, Modal, PaperPreview } from "./shared";
import { toPdf, defaultFileBase, sanitizeFileBase } from "../../core/export";
import { reviewFollowUp } from "../../core/tailor/pipeline";
import {
  findApplication, isActive, isoDay, STATUS_LABEL, STATUSES, todoItems,
} from "../../core/applications/applications";
import type { Application, ApplicationStatus } from "../../core/domain/model";

const fmtDay = (day: string) => (day ? day.split("-").reverse().join("/") : "");
const safeUrl = (u: string) => (/^https:\/\//i.test(u) ? u : "");

function StatusSelect(props: { value: ApplicationStatus; onChange: (v: ApplicationStatus) => void; label?: string }) {
  return (
    <label className="field" style={{ marginBottom: 0 }}>
      <span>{props.label ?? "Estado"}</span>
      <select value={props.value} onChange={(e) => props.onChange(e.target.value as ApplicationStatus)}>
        {STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
      </select>
    </label>
  );
}

type Draft = Pick<Application, "company" | "role" | "url" | "status" | "sentDate" | "nextStep" | "nextDate" | "contact" | "notes">;

function Editor(props: { initial: Partial<Draft>; saveLabel: string; onSave: (d: Draft) => Promise<void>; onCancel?: () => void }) {
  const [f, setF] = useState<Draft>({
    company: "", role: "", url: "", status: "enviada", sentDate: isoDay(Date.now()), nextStep: "", nextDate: "", contact: "", notes: "",
    ...props.initial,
  });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const up = <K extends keyof Draft>(k: K) => (v: Draft[K]) => setF((o) => ({ ...o, [k]: v }));
  const ok = f.company.trim() !== "" || f.role.trim() !== "";
  const submit = async () => {
    setBusy(true); setErr("");
    try {
      await props.onSave({ ...f, company: f.company.trim(), role: f.role.trim(), url: f.url.trim() });
    } catch {
      setErr("No pude guardarla. Intenta de nuevo.");
    } finally { setBusy(false); }
  };
  return (
    <div className="stack">
      <div className="row">
        <div style={{ flex: "1 1 180px" }}><Field label="Empresa" value={f.company} onChange={up("company")} /></div>
        <div style={{ flex: "1 1 180px" }}><Field label="Puesto" value={f.role} onChange={up("role")} /></div>
      </div>
      <Field label="Enlace del aviso" value={f.url} onChange={up("url")} placeholder="https://…" />
      <div className="row">
        <div style={{ flex: "1 1 160px" }}><StatusSelect value={f.status} onChange={up("status")} /></div>
        <div style={{ flex: "1 1 160px" }}><Field label="Fecha de envío" type="date" value={f.sentDate} onChange={up("sentDate")} /></div>
      </div>
      <div className="row">
        <div style={{ flex: "2 1 220px" }}><Field label="Próximo paso (opcional)" value={f.nextStep} onChange={up("nextStep")} placeholder="Ej.: escribirle a quien recluta" /></div>
        <div style={{ flex: "1 1 140px" }}><Field label="Para cuándo" type="date" value={f.nextDate} onChange={up("nextDate")} /></div>
      </div>
      <Field label="Contacto (opcional)" value={f.contact} onChange={up("contact")} placeholder="Quién recluta o te refirió" />
      <Field label="Notas (opcional)" textarea value={f.notes} onChange={up("notes")} placeholder="Sueldo que pediste, qué te preguntaron, impresiones…" />
      {err && <p className="error" role="alert">{err}</p>}
      <div className="row">
        <button className="btn primary" disabled={!ok || busy} onClick={() => void submit()}>{busy ? "Guardando…" : props.saveLabel}</button>
        {props.onCancel && <button className="btn" onClick={props.onCancel}>Cancelar</button>}
      </div>
    </div>
  );
}

/** End of the export step: the application is noted on its own; this is where it is marked as sent. */
export function RegisterCard(props: { company: string; role: string; url: string; contact: string; profileName: string; onSent: () => Promise<void> }) {
  const { company, role, url, contact, profileName } = props;
  const applications = useApp((s) => s.applications);
  const track = useApp((s) => s.trackApplication);
  const save = useApp((s) => s.saveApplication);
  const hit = findApplication(applications, { company, role, url });
  const sent = hit !== undefined && hit.status !== "preparando";
  const [editing, setEditing] = useState(false);
  const [msg, setMsg] = useState("");

  // What is adapted is noted by itself as "preparando", even if it is not sent yet.
  useEffect(() => { void track({ company, role, url, profileName }); }, [company, role, url, profileName, track]);

  const saveIt = async (d: Draft) => {
    const rec = await save({ ...(hit ?? {}), ...d, profileName: profileName || hit?.profileName || "" });
    if (rec.status !== "preparando") await props.onSent().catch(() => undefined);
    setEditing(false);
    setMsg("✓ Guardada, con una copia del CV que usaste. La ves y la gestionas en Historial.");
  };

  return (
    <div className="card">
      <h2>Registrar la postulación</h2>
      <p className="muted small">
        Ya la anoté en tu historial como «Preparando», con una copia de este CV. CVFlow no envía nada por ti: cuando
        mandes el CV en la página del aviso, márcala como enviada.
      </p>
      {sent && hit && !editing && (
        <div>
          <p role="status">✓ <b>{STATUS_LABEL[hit.status]}</b>{hit.sentDate ? ` · enviada el ${fmtDay(hit.sentDate)}` : ""}</p>
          <div className="row">
            <div style={{ flex: "1 1 180px" }}>
              <StatusSelect label="Cambiar estado" value={hit.status} onChange={(v) => void save({ id: hit.id, status: v })} />
            </div>
            <button className="btn" onClick={() => setEditing(true)}>Editar datos</button>
          </div>
        </div>
      )}
      {(!sent || editing) && (
        <Editor
          key={hit?.id ?? "new"}
          initial={{
            company: hit?.company || company, role: hit?.role || role, url: hit?.url || url, contact: hit?.contact || contact,
            notes: hit?.notes ?? "", status: hit && hit.status !== "preparando" ? hit.status : "enviada", sentDate: hit?.sentDate || isoDay(Date.now()),
          }}
          saveLabel={sent ? "Guardar cambios" : "Guardar como enviada"}
          onSave={saveIt}
          onCancel={editing ? () => setEditing(false) : undefined}
        />
      )}
      {msg && <p className="muted small" role="status" style={{ marginTop: 8 }}>{msg}</p>}
    </div>
  );
}

function Row({ it }: { it: Application }) {
  const save = useApp((s) => s.saveApplication);
  const remove = useApp((s) => s.removeApplication);
  const [editing, setEditing] = useState(false);
  const [viewing, setViewing] = useState(false);
  const [err, setErr] = useState("");
  const link = safeUrl(it.url);

  if (editing) {
    return (
      <div className="card">
        <Editor initial={it} saveLabel="Guardar" onSave={async (d) => { await save({ id: it.id, ...d }); setEditing(false); }} onCancel={() => setEditing(false)} />
      </div>
    );
  }
  const downloadCopy = async () => {
    if (!it.cvCopy) return;
    setErr("");
    try { await toPdf(it.cvCopy, `${sanitizeFileBase(defaultFileBase(it.cvCopy, it.company))}.pdf`); }
    catch (e) { setErr(e instanceof Error ? e.message : "No pude exportar el archivo."); }
  };
  return (
    <div className="card">
      <div className="spread" style={{ alignItems: "flex-start", gap: 8 }}>
        <div style={{ minWidth: 0 }}>
          <b>{it.role || "(sin puesto)"}</b>
          <div className="small">{it.company || "(sin empresa)"}</div>
          <div className="muted small">
            {it.sentDate ? `Enviada el ${fmtDay(it.sentDate)}` : `Anotada el ${new Date(it.createdAt).toLocaleDateString()}`}
            {it.contact ? ` · ${it.contact}` : ""}
            {it.profileName ? ` · perfil ${it.profileName}` : ""}
          </div>
        </div>
        <span className="chip">{STATUS_LABEL[it.status]}</span>
      </div>
      {(it.nextStep || it.nextDate) && (
        <p className="small" style={{ marginTop: 6 }}><b>Próximo paso: </b>{it.nextStep || "(sin detalle)"}{it.nextDate ? ` · ${fmtDay(it.nextDate)}` : ""}</p>
      )}
      {it.notes && <p className="small" style={{ whiteSpace: "pre-wrap", marginTop: 6 }}>{it.notes}</p>}
      <p className="muted small" style={{ marginTop: 6 }}>
        {it.cvCopy ? `CV usado: copia del ${new Date(it.cvCopyAt).toLocaleDateString()}.` : "Todavía no tiene copia del CV: se guarda al exportar."}
      </p>
      <div className="row" style={{ marginTop: 8, alignItems: "flex-end" }}>
        <div style={{ flex: "1 1 160px" }}>
          <StatusSelect value={it.status} onChange={(v) => void save({ id: it.id, status: v })} />
        </div>
        {it.cvCopy && <button className="btn" onClick={() => setViewing(true)}>Ver CV usado</button>}
        {it.cvCopy && <button className="btn" onClick={() => void downloadCopy()}>Descargar PDF</button>}
        {link && <a className="btn" href={link} target="_blank" rel="noreferrer">Abrir aviso</a>}
        <button className="btn" onClick={() => setEditing(true)}>Editar</button>
        <button
          className="btn ghost danger"
          onClick={() => void ask(`¿Borrar la postulación a ${it.company || it.role || "esta oferta"}? También se borra la copia del CV que guardaba.`).then((ok) => { if (ok) void remove(it.id).catch(() => setErr("No pude borrarla.")); })}
        >Borrar</button>
      </div>
      {err && <p className="error" role="alert">{err}</p>}
      {viewing && it.cvCopy && (
        <Modal title={`CV usado · ${it.company || it.role}`} onClose={() => setViewing(false)}>
          <PaperPreview s={it.cvCopy} />
        </Modal>
      )}
    </div>
  );
}

function ToDo({ items }: { items: Application[] }) {
  const settings = useApp((s) => s.settings);
  const list = todoItems(items, Date.now());
  const [busy, setBusy] = useState(false);
  const [out, setOut] = useState("");
  const [err, setErr] = useState("");
  const ctl = useRef<AbortController | null>(null);
  useEffect(() => () => ctl.current?.abort(), []);
  if (!items.some(isActive)) return null;
  const run = async () => {
    ctl.current?.abort();
    const c = new AbortController();
    ctl.current = c; setBusy(true); setErr("");
    try { setOut(await reviewFollowUp(items, settings, c.signal)); }
    catch (e) { if (!c.signal.aborted) setErr(e instanceof Error ? e.message : "No pude hacer la revisión."); }
    finally { if (ctl.current === c) { ctl.current = null; setBusy(false); } }
  };
  return (
    <div className="card">
      <h3 style={{ marginTop: 0 }}>{list.length ? `Para hacer (${list.length})` : "Para hacer"}</h3>
      {list.length === 0 && <p className="muted small">Nada pendiente por ahora. Anota un próximo paso con fecha en cada postulación y te lo recuerdo acá.</p>}
      {list.length > 0 && <ul>{list.map((t) => <li key={t.id} className="small"><b>{t.name}</b>: {t.text}</li>)}</ul>}
      <div className="row" style={{ marginTop: 8 }}>
        {busy ? (
          <>
            <div className="spinner" /><span className="muted small">Revisando…</span>
            <button className="btn ghost" onClick={() => ctl.current?.abort()}>Cancelar</button>
          </>
        ) : <button className="btn" onClick={() => void run()}>{out ? "Revisar de nuevo con IA" : "Revisar seguimiento con IA"}</button>}
      </div>
      <p className="muted small">La revisión con IA envía solo puesto, empresa, estado, fechas y próximo paso. No envía tus notas, contactos ni CV.</p>
      {err && <p className="error" role="alert">{err}</p>}
      {out && <div className="notice" role="status" style={{ whiteSpace: "pre-wrap" }}>{out}</div>}
    </div>
  );
}

export function ApplicationsView() {
  const all = useApp((s) => s.applications);
  const save = useApp((s) => s.saveApplication);
  const [filter, setFilter] = useState<"todas" | ApplicationStatus>("todas");
  const [q, setQ] = useState("");
  const [adding, setAdding] = useState(false);
  const active = all.filter(isActive).length;
  const query = q.trim().toLowerCase();
  const shown = all.filter((a) =>
    (filter === "todas" || a.status === filter)
    && (!query || [a.company, a.role, a.notes, a.contact, a.nextStep].join(" ").toLowerCase().includes(query)));
  const count = (s: ApplicationStatus) => all.filter((a) => a.status === s).length;

  return (
    <div>
      <div className="spread">
        <h2 style={{ margin: 0 }}>
          {all.length ? `${all.length} ${all.length === 1 ? "postulación" : "postulaciones"} · ${active} ${active === 1 ? "activa" : "activas"}` : "Postulaciones"}
        </h2>
        {!adding && <button className="btn primary" onClick={() => setAdding(true)}>Agregar</button>}
      </div>
      <ToDo items={all} />
      {adding && (
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Nueva postulación</h3>
          <Editor initial={{}} saveLabel="Guardar" onSave={async (d) => { await save(d); setAdding(false); }} onCancel={() => setAdding(false)} />
        </div>
      )}
      {all.length === 0 && !adding && (
        <div className="empty card">
          <p>Todavía no anotaste postulaciones.</p>
          <p className="muted small">Se agregan solas cuando exportas un CV adaptado, y guardan una copia de ese CV. También puedes cargarlas a mano con Agregar.</p>
        </div>
      )}
      {all.length > 0 && (
        <>
          <div className="row" role="group" aria-label="Filtrar por estado" style={{ margin: "10px 0", flexWrap: "wrap" }}>
            <button className={`btn ${filter === "todas" ? "primary" : ""}`} onClick={() => setFilter("todas")}>Todas ({all.length})</button>
            {STATUSES.filter(count).map((s) => (
              <button key={s} className={`btn ${filter === s ? "primary" : ""}`} onClick={() => setFilter(s)}>{STATUS_LABEL[s]} ({count(s)})</button>
            ))}
          </div>
          {all.length > 4 && (
            <label className="field">
              <input type="search" value={q} placeholder="Buscar por empresa, puesto o notas" aria-label="Buscar postulaciones" onChange={(e) => setQ(e.target.value)} />
            </label>
          )}
          {shown.length === 0 && <p className="muted">Ninguna postulación coincide.</p>}
          {shown.map((it) => <Row key={it.id} it={it} />)}
        </>
      )}
    </div>
  );
}
