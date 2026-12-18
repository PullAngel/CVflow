import { useEffect, useRef, useState } from "react";
import { useApp } from "../../state/store";
import { readOfferImages, readOfferPage } from "../../core/tailor/pipeline";
import { getPageFetcher, PageFetchError } from "../../core/offer/pageRead";
import { BOOKMARKLET, composeOffer, type OfferRead } from "../../core/offer/reader";
import { CONFIRMED_SITES, linkRefusal, siteNames } from "../../core/offer/platforms";
import { expiry } from "../../core/offer/expiry";

/*
 * Order of the ways in, most reliable first (Angel, 2026-12-18): paste the
 * text or upload a screenshot; a link only for the sites in platforms.ts; the
 * bookmarklet, folded away, for any other site. Nothing on this screen offers
 * what has not been seen working.
 */
type Mode = "text" | "photo" | "link";
const MODES: [Mode, string][] = [["text", "Pegar texto"], ["photo", "Subir captura"], ["link", "Link"]];
const txt = (x: unknown) => (x == null ? "" : String(x).trim());

/** A big photo is shrunk before it is sent: reading it does not need more. */
async function shrink(file: File): Promise<Blob> {
  try {
    if (file.size < 1.5e6 || typeof createImageBitmap !== "function") return file;
    const bitmap = await createImageBitmap(file);
    const k = Math.min(1, 1800 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * k);
    canvas.height = Math.round(bitmap.height * k);
    canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return await new Promise<Blob>((done) => canvas.toBlob((b) => done(b ?? file), "image/jpeg", 0.85));
  } catch {
    return file;
  }
}

/** The bookmarklet, for any site, folded away: it works, but it is the slowest way. */
function Bookmarklet() {
  const [copied, setCopied] = useState("");
  const copy = async () => {
    try { await navigator.clipboard.writeText(BOOKMARKLET); setCopied("✓ Copiado."); }
    catch { setCopied("Tu navegador no me deja copiar desde aquí: selecciona el texto del recuadro y cópialo."); }
  };
  return (
    <details className="small">
      <summary>Otra forma, en la computadora: el marcador «Copiar a CVFlow»</summary>
      <div className="stack">
        <p className="small">
          Sirve para cualquier portal, LinkedIn incluido. Corre sobre la página del aviso que ya tienes abierta en tu navegador,
          con tu sesión si hace falta, y copia el título, la empresa, el link y la descripción. Después lo pegas en «Pegar texto».
          No manda nada a ningún lado. Va bien en la computadora; en el teléfono es incómodo, ahí conviene la captura.
        </p>
        <ol className="small">
          <li>Crea un marcador nuevo en tu navegador. Como nombre pon «Copiar a CVFlow» y como dirección pega el código de abajo.</li>
          <li>Abre el aviso en el portal y toca el marcador.</li>
          <li>Vuelve aquí y pega en «Pegar texto».</li>
        </ol>
        <textarea readOnly value={BOOKMARKLET} rows={3} style={{ fontFamily: "monospace", fontSize: 12 }}
          onFocus={(e) => e.target.select()} aria-label="Código del marcador" />
        <div className="row"><button type="button" className="btn" onClick={() => void copy()}>Copiar el código</button></div>
        {copied && <p className="muted small" role="status">{copied}</p>}
      </div>
    </details>
  );
}

/** Ways to bring a posting in; the text box itself is passed in so typing stays cheap. */
export function OfferInput({ Paste }: { Paste: () => JSX.Element }) {
  const raw = useApp((s) => s.session.job.rawText);
  const url = useApp((s) => s.session.job.url);
  const company = useApp((s) => s.session.job.company);
  const reading = useApp((s) => s.session.job.reading ?? null);
  const settings = useApp((s) => s.settings);
  const update = useApp((s) => s.updateSessionJob);
  const [mode, setMode] = useState<Mode>("text");
  const [link, setLink] = useState(url);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: "error" | "note"; text: string } | null>(null);
  const [files, setFiles] = useState<File[]>([]);
  const ctl = useRef<AbortController | null>(null);
  useEffect(() => { if (url) setLink((l) => l || url); }, [url]);
  useEffect(() => () => ctl.current?.abort(), []);

  const apply = (data: OfferRead, via: string, source: string) => {
    const { rawText, reading: r } = composeOffer(data, via);
    update({ rawText, reading: r, ...(source ? { url: source } : {}), ...(txt(data.company) && !company.trim() ? { company: txt(data.company) } : {}) });
    setMode("text");
  };
  const run = async (work: (signal: AbortSignal) => Promise<void>) => {
    ctl.current?.abort();
    const c = new AbortController();
    ctl.current = c;
    setBusy(true); setMsg(null);
    try { await work(c.signal); }
    catch (e) { if (!c.signal.aborted) setMsg({ kind: "error", text: e instanceof Error && e.message ? e.message : "No pude completar la lectura. Intenta de nuevo o pega el texto." }); }
    finally { if (ctl.current === c) { ctl.current = null; setBusy(false); } }
  };
  const cancel = () => { ctl.current?.abort(); ctl.current = null; setBusy(false); };

  const onLink = () => {
    const u = link.trim();
    update({ url: u });
    const refusal = linkRefusal(u);
    if (refusal) { setMsg({ kind: "error", text: refusal }); return; }
    return run(async (signal) => {
      try {
        const r = await readOfferPage(u, settings, signal);
        if (signal.aborted) return;
        apply(r.data, "link", u);
        setMsg({ kind: "note", text: r.method === "jsonld"
          ? `Listo: ${r.via} abrió la página y traje el aviso de sus datos estructurados. Revísalo igual.`
          : `Listo: ${r.via} abrió la página y Claude separó el aviso del resto. Revísalo por si falta alguna parte.` });
      } catch (e) {
        if (signal.aborted) return;
        if (!(e instanceof PageFetchError)) throw e;
        setMsg({ kind: "error", text: e.kind === "gone"
          ? `${e.message} Si en el sitio lo ves abierto, copia el texto o sube una captura.`
          : `${e.message} Copia el texto del aviso y pégalo, o sube una captura.` });
      }
    });
  };
  const onPhoto = () => run(async (signal) => {
    const shown = await Promise.all(files.slice(0, 4).map(shrink));
    const data = await readOfferImages(shown, settings, signal);
    if (signal.aborted) return;
    if (!data) { setMsg({ kind: "error", text: "No encontré un aviso de trabajo en esa imagen. Prueba con una captura más nítida o pega el texto." }); return; }
    apply(data, "foto", "");
    setMsg({ kind: "note", text: "Listo: transcribí la captura. Revisa el texto por si alguna palabra se leyó mal." });
  });

  const closed = raw.trim() ? expiry(raw, reading) : null;
  const refusal = link.trim() ? linkRefusal(link) : "";
  const spinner = (
    <div className="row">
      <div className="spinner" />
      <span className="muted small">{mode === "link" ? "Abriendo el aviso…" : "Leyendo la captura…"}</span>
      <button type="button" className="btn ghost" onClick={cancel}>Cancelar</button>
    </div>
  );

  return (
    <div className="stack">
      <div className="row" role="group" aria-label="Cómo traer la oferta" style={{ flexWrap: "wrap" }}>
        {MODES.filter(([k]) => k !== "link" || getPageFetcher()).map(([k, l]) => (
          <button key={k} type="button" className={`btn ${mode === k ? "primary" : "ghost"}`} aria-pressed={mode === k} disabled={busy}
            onClick={() => { setMode(k); setMsg(null); }}>{l}</button>
        ))}
      </div>
      {mode === "text" && <Paste />}
      {mode === "link" && (
        <div className="stack">
          <label className="field">
            <span>Link del aviso</span>
            <input type="url" inputMode="url" placeholder="https://…" value={link} disabled={busy} onChange={(e) => { setLink(e.target.value); setMsg(null); }} />
          </label>
          <p className="muted small">
            {CONFIRMED_SITES.length
              ? `Solo para avisos de ${siteNames()}: son los portales que probé con el lector de páginas ${getPageFetcher()?.label ?? "TinyFish"} y traen el aviso completo. `
              : "Todavía no hay portales confirmados para leer con el link. "}
            LinkedIn, Indeed y Glassdoor no dejan leer sus avisos así. Para cualquier otro portal, pega el texto o sube una captura.
          </p>
          {refusal && <p className="small" role="status">{refusal}</p>}
          <details className="small">
            <summary>Hace falta el conector TinyFish (gratis)</summary>
            <ol>
              <li>Crea una cuenta gratis en TinyFish (no pide tarjeta; lee hasta 1.000 páginas por día).</li>
              <li>En claude.ai, abre Ajustes › Conectores, agrega «TinyFish» e inicia sesión con esa cuenta.</li>
              <li>Vuelve aquí y lee un link: la primera vez Claude te pregunta si esta página puede usar el conector.</li>
            </ol>
            <p className="muted">La página solo le pide a TinyFish la dirección del aviso; no le manda tu CV ni tus datos. Después Claude separa el aviso del resto de la página, y eso gasta un poco de tu plan.</p>
          </details>
          {busy ? spinner : (
            <button type="button" className="btn primary" disabled={!/^https?:\/\/[^\s/]+\.[^\s]+$/.test(link.trim()) || !!refusal} onClick={() => void onLink()}>Leer el aviso</button>
          )}
        </div>
      )}
      {mode === "photo" && (
        <div className="stack">
          <label className="field">
            <span>Captura o foto del aviso (hasta 4)</span>
            <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" multiple disabled={busy}
              onChange={(e) => { setFiles([...(e.target.files ?? [])].slice(0, 4)); setMsg(null); }} />
          </label>
          <p className="muted small">La imagen se envía a Claude para leerla. Recórtala si muestra datos tuyos que no hacen falta.</p>
          {busy ? spinner : (
            <button type="button" className="btn primary" disabled={!files.length} onClick={() => void onPhoto()}>
              {files.length > 1 ? `Leer las ${files.length} capturas` : "Leer la captura"}
            </button>
          )}
        </div>
      )}
      {msg && <p className={msg.kind === "error" ? "error" : "muted small"} role="status">{msg.text}</p>}
      <Bookmarklet />
      {reading && reading.asks.length > 0 && reading.sig === raw.trim().slice(0, 160) && (
        <div className="card" role="note">
          <b className="small">Además del CV, esta postulación pide:</b>
          <ul>{reading.asks.map((x, i) => <li key={i} className="small">{x}</li>)}</ul>
          <p className="muted small">Lo sumé al final del texto de la oferta para que el análisis lo tenga en cuenta. Revisa el aviso por si el formulario pide algo más.</p>
        </div>
      )}
      {closed && (
        <div className="warning" role="note">
          <b>{closed.level === "closed" ? "Esta oferta parece vencida." : "Esta oferta puede estar cerrada."}</b>{" "}
          {closed.reason} Puedes adaptar el CV igual; antes de postularte, revisa que siga abierta.
        </div>
      )}
    </div>
  );
}
