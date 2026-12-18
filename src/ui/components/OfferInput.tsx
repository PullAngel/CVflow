import { useEffect, useRef, useState } from "react";
import { useApp } from "../../state/store";
import { readOfferImages, readOfferLink, readOfferPage } from "../../core/tailor/pipeline";
import { getPageFetcher, PageFetchError } from "../../core/offer/pageRead";
import { BOOKMARKLET, composeOffer, type LinkRead, type OfferRead } from "../../core/offer/reader";
import { expiry } from "../../core/offer/expiry";

type Mode = "text" | "link" | "photo" | "portal";
const MODES: [Mode, string][] = [["text", "Pegar texto"], ["link", "Link del aviso"], ["photo", "Foto o captura"], ["portal", "Desde LinkedIn u otro portal"]];
const host = (u: string) => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return ""; } };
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

function Portal({ onPaste }: { onPaste: () => void }) {
  const [copied, setCopied] = useState("");
  const copy = async () => {
    try { await navigator.clipboard.writeText(BOOKMARKLET); setCopied("✓ Copiado."); }
    catch { setCopied("Tu navegador no me deja copiar desde aquí: selecciona el texto del recuadro y cópialo."); }
  };
  return (
    <div className="stack">
      <p className="small">
        LinkedIn y muchos portales solo muestran el aviso completo con la sesión iniciada, y Claude no puede entrar con tu cuenta.
        Este atajo copia el aviso que tú estás viendo en tu navegador, para pegarlo aquí. Es gratis y no usa ningún servicio externo.
      </p>
      <ol className="small">
        <li>En la computadora, crea un marcador nuevo en tu navegador. Como nombre pon «Copiar a CVFlow» y como dirección pega el código de abajo.</li>
        <li>Abre el aviso en LinkedIn, Bumeran, ZonaJobs, Computrabajo u otro portal, con tu sesión iniciada si hace falta.</li>
        <li>Toca el marcador «Copiar a CVFlow». Copia el título, la empresa, el link y la descripción.</li>
        <li>Vuelve aquí y pégalo en «Pegar texto».</li>
      </ol>
      <textarea readOnly value={BOOKMARKLET} rows={4} style={{ fontFamily: "monospace", fontSize: 12 }}
        onFocus={(e) => e.target.select()} aria-label="Código del marcador" />
      <div className="row">
        <button type="button" className="btn" onClick={() => void copy()}>Copiar el código</button>
        <button type="button" className="btn primary" onClick={onPaste}>Ya lo copié, ir a Pegar texto</button>
      </div>
      {copied && <p className="muted small" role="status">{copied}</p>}
      <p className="muted small">
        En el teléfono es más simple usar «Compartir › Copiar enlace» del aviso y pegarlo en «Link del aviso», o sacar una captura
        y usar «Foto o captura». Si el portal te deja ver la descripción completa, también puedes seleccionarla y copiarla a mano.
      </p>
    </div>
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
  const [candidate, setCandidate] = useState<{ url: string; data: OfferRead } | null>(null);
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
    setBusy(true); setMsg(null); setCandidate(null);
    try { await work(c.signal); }
    catch (e) { if (!c.signal.aborted) setMsg({ kind: "error", text: e instanceof Error && e.message ? e.message : "No pude completar la lectura. Intenta de nuevo o pega el texto." }); }
    finally { if (ctl.current === c) { ctl.current = null; setBusy(false); } }
  };
  const cancel = () => { ctl.current?.abort(); ctl.current = null; setBusy(false); };

  const onLink = () => {
    const u = link.trim();
    update({ url: u });
    return run(async (signal) => {
      // 1. The page itself, opened by a connector of the person's (exact, and free with TinyFish).
      let why = "";
      if (getPageFetcher()) {
        try {
          const r = await readOfferPage(u, settings, signal);
          if (signal.aborted) return;
          apply(r.data, "link", u);
          setMsg({ kind: "note", text: r.method === "jsonld"
            ? `Listo: ${r.via} abrió la página y traje el aviso completo de sus datos estructurados. Revísalo igual.`
            : `Listo: ${r.via} abrió la página y Claude separó el aviso del resto. Revísalo por si falta alguna parte.` });
          return;
        } catch (e) {
          if (signal.aborted) return;
          if (!(e instanceof PageFetchError)) throw e;
          if (e.kind === "login" || e.kind === "blocked") {
            setMsg({ kind: "error", text: `${e.message} Usa «Desde LinkedIn u otro portal»: copia el aviso desde tu navegador, con tu sesión.` });
            return;
          }
          why = e.message;
        }
      }
      // 2. Web search: finds the page only when a search engine has it.
      const r: LinkRead = await readOfferLink(u, settings, signal);
      if (signal.aborted) return;
      if (r.ok) { apply(r.data, "link", u); setMsg({ kind: "note", text: "Listo: traje el texto del aviso con la búsqueda web. Revísalo, porque puede faltar alguna parte." }); }
      else if (r.other && r.data) setCandidate({ url: r.other, data: r.data });
      else setMsg({ kind: "error", text: `${why ? why + " " : ""}La búsqueda web tampoco encontró esa página. Usa «Desde LinkedIn u otro portal», pega el texto o sube una captura.` });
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
        {MODES.map(([k, l]) => (
          <button key={k} type="button" className={`btn ${mode === k ? "primary" : "ghost"}`} aria-pressed={mode === k} disabled={busy}
            onClick={() => { setMode(k); setMsg(null); setCandidate(null); }}>{l}</button>
        ))}
      </div>
      {mode === "text" && <Paste />}
      {mode === "portal" && <Portal onPaste={() => { setMode("text"); setMsg(null); }} />}
      {mode === "link" && (
        <div className="stack">
          <label className="field">
            <span>Link del aviso</span>
            <input type="url" inputMode="url" placeholder="https://…" value={link} disabled={busy} onChange={(e) => setLink(e.target.value)} />
          </label>
          {getPageFetcher() ? (
            <p className="muted small">
              Primero abro la página con tu conector {getPageFetcher()!.label} (si lo tienes conectado en claude.ai) y traigo el aviso tal
              como está. Si no está conectado, busco el aviso en la web, que es menos exacto y gasta más de tu plan.
            </p>
          ) : (
            <p className="muted small">
              Claude no puede abrir links: busca ese aviso en la web y, si encuentra esa misma página, trae su texto. Usa la búsqueda web,
              que gasta más de tu plan. Funciona mejor con avisos públicos; si es de LinkedIn y no lo encuentra, usa «Desde LinkedIn u otro portal».
            </p>
          )}
          {getPageFetcher() && (
            <details className="small">
              <summary>Cómo conectar el lector de páginas (gratis)</summary>
              <ol>
                <li>Crea una cuenta gratis en TinyFish (no pide tarjeta; lee hasta 1.000 páginas por día).</li>
                <li>En claude.ai, abre Ajustes › Conectores, agrega «TinyFish» e inicia sesión con esa cuenta.</li>
                <li>Vuelve aquí y lee un link: la primera vez Claude te pregunta si esta página puede usar el conector.</li>
              </ol>
              <p className="muted">La página solo le pide a TinyFish la dirección del aviso; no le manda tu CV ni tus datos.</p>
            </details>
          )}
          {busy ? spinner : (
            <button type="button" className="btn primary" disabled={!/^https?:\/\/[^\s/]+\.[^\s]+$/.test(link.trim())} onClick={() => void onLink()}>Leer el aviso</button>
          )}
          {candidate && (
            <div className="card">
              <p className="small">
                No encontré esa página exacta, pero sí un aviso que parece el mismo en {host(candidate.url)}: «{txt(candidate.data.title) || "sin título"}»
                {txt(candidate.data.company) ? ` de ${txt(candidate.data.company)}` : ""}.
              </p>
              <div className="row">
                <button type="button" className="btn" onClick={() => { apply(candidate.data, "link", candidate.url); setCandidate(null); setMsg({ kind: "note", text: `Listo: usé el aviso de ${host(candidate.url)}. Revisa que sea el mismo puesto.` }); }}>Usar ese aviso</button>
                <button type="button" className="btn ghost" onClick={() => { setCandidate(null); setMode("text"); }}>Lo pego yo</button>
              </div>
            </div>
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
