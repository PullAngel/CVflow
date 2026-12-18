import { useEffect, useRef, useState } from "react";
import { useApp } from "../../state/store";
import { Modal } from "./shared";
import { ask } from "../dialog";
import { addPhoto, photoBank, removePhoto, renamePhoto, setDefaultPhoto } from "../../core/photo";
import { cropToPhoto, drawCrop, openImage } from "../photoImage";

const PREVIEW = 280;

/** Pick the part of a picture that becomes the photo: drag to move, slider or wheel to zoom. */
export function PhotoCropper({ file, onDone, onCancel }: { file: Blob; onDone: (photo: string) => void; onCancel: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [bitmap, setBitmap] = useState<ImageBitmap | null>(null);
  const [error, setError] = useState("");
  // Faces sit in the upper part of a portrait, so the cut starts a little high.
  const [crop, setCrop] = useState({ zoom: 1, x: 0.5, y: 0.25 });
  const drag = useRef<{ px: number; py: number } | null>(null);

  useEffect(() => {
    let live = true;
    let loaded: ImageBitmap | null = null;
    openImage(file).then((b) => { loaded = b; if (live) setBitmap(b); else b.close(); })
      .catch((e: Error) => { if (live) setError(e.message); });
    return () => { live = false; loaded?.close(); };
  }, [file]);

  useEffect(() => { if (bitmap && canvas.current) drawCrop(canvas.current, bitmap, crop, PREVIEW); }, [bitmap, crop]);

  const move = (dxPx: number, dyPx: number) => {
    if (!bitmap) return;
    const side = Math.min(bitmap.width, bitmap.height) / crop.zoom;
    const toImage = side / PREVIEW; // screen pixels → picture pixels
    const room = (total: number) => Math.max(1, total - side);
    setCrop((c) => ({
      ...c,
      x: Math.min(1, Math.max(0, c.x - (dxPx * toImage) / room(bitmap.width))),
      y: Math.min(1, Math.max(0, c.y - (dyPx * toImage) / room(bitmap.height))),
    }));
  };

  const confirm = () => {
    if (!bitmap) return;
    try { onDone(cropToPhoto(bitmap, crop)); } catch (e) { setError(e instanceof Error ? e.message : "No pude usar esa imagen."); }
  };

  return (
    <Modal title="Acomoda tu foto" onClose={onCancel}>
      {error && <div className="error" role="alert">{error}</div>}
      {!bitmap && !error && <div className="spinner" />}
      {bitmap && (
        <>
          <p className="muted small">Arrastra para centrar tu cara. El cuadrado es lo que saldrá en el CV.</p>
          <div style={{ display: "flex", justifyContent: "center" }}>
            <canvas
              ref={canvas} width={PREVIEW} height={PREVIEW} tabIndex={0}
              aria-label="Vista previa del recorte. Usa las flechas para mover."
              style={{ width: PREVIEW, maxWidth: "100%", borderRadius: 8, touchAction: "none", cursor: "grab", border: "1px solid var(--border, #ccc)" }}
              onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); drag.current = { px: e.clientX, py: e.clientY }; }}
              onPointerMove={(e) => {
                if (!drag.current) return;
                move(e.clientX - drag.current.px, e.clientY - drag.current.py);
                drag.current = { px: e.clientX, py: e.clientY };
              }}
              onPointerUp={() => { drag.current = null; }}
              onKeyDown={(e) => {
                const step = 12;
                const d: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
                if (d[e.key]) { e.preventDefault(); move(...d[e.key]); }
              }}
            />
          </div>
          <label className="field">
            <span>Acercar</span>
            <input type="range" min={1} max={4} step={0.05} value={crop.zoom}
              onChange={(e) => setCrop((c) => ({ ...c, zoom: Number(e.target.value) }))} />
          </label>
        </>
      )}
      <div className="row" style={{ justifyContent: "flex-end", marginTop: 12 }}>
        <button className="btn" onClick={onCancel}>Cancelar</button>
        <button className="btn primary" disabled={!bitmap} onClick={confirm}>Usar este recorte</button>
      </div>
    </Modal>
  );
}

/** Every photo the person saved: add (with a cut), name, choose the default, remove. Nothing is replaced silently. */
export function PhotoBank() {
  const base = useApp((s) => s.base);
  const setBase = useApp((s) => s.setBase);
  const savePoint = useApp((s) => s.savePoint);
  const bank = photoBank(base.personal);
  const [cropping, setCropping] = useState<File | null>(null);
  const [error, setError] = useState("");

  const update = (personal: typeof base.personal) => setBase({ ...base, personal });

  const add = async (photo: string, fileName: string) => {
    setCropping(null);
    setError("");
    try {
      const name = fileName.replace(/\.[^.]+$/, "") || `Foto ${bank.length + 1}`;
      await update(addPhoto(base.personal, photo, name));
    } catch (e) { setError(e instanceof Error ? e.message : "No pude guardar esa foto."); }
  };

  const remove = async (id: string, name: string) => {
    if (!(await ask(`¿Quitar «${name || "esta foto"}» de tu banco? Si algún perfil la usaba, pasa a usar tu foto predeterminada.`))) return;
    await savePoint(`Antes de quitar la foto «${name || "sin nombre"}»`);
    await update(removePhoto(base.personal, id));
  };

  return (
    <div className="field">
      <span className="label">Fotos para el CV (opcional)</span>
      {bank.length === 0 && <p className="muted small">Todavía no guardaste ninguna.</p>}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))", gap: 10 }}>
        {bank.map((ph) => {
          const isDefault = ph.data === base.personal.photo;
          return (
            <div key={ph.id} className="card" style={{ padding: 8, margin: 0 }}>
              <img src={ph.data} alt={ph.name || "Foto"} width={96} height={96} style={{ borderRadius: 8, objectFit: "cover", display: "block", margin: "0 auto 6px" }} />
              <input aria-label="Nombre de la foto" value={ph.name} placeholder="Nombre"
                onChange={(e) => void update(renamePhoto(base.personal, ph.id, e.target.value))} />
              {isDefault
                ? <p className="small" style={{ margin: "6px 0 0" }}><b>✓ Predeterminada</b></p>
                : <button className="btn" style={{ marginTop: 6, width: "100%" }} onClick={() => void update(setDefaultPhoto(base.personal, ph.id))}>Usar como predeterminada</button>}
              <button className="btn ghost" style={{ marginTop: 4, width: "100%" }} onClick={() => void remove(ph.id, ph.name)}>Quitar</button>
            </div>
          );
        })}
      </div>
      <div className="row" style={{ marginTop: 8 }}>
        <label className="btn">
          Agregar foto
          <input type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) setCropping(f); e.target.value = ""; }} />
        </label>
      </div>
      <p className="muted small">Se guardan en tu dispositivo y solo van dentro del archivo del CV. Nunca se envían a la IA. Agregar una foto no reemplaza las otras. Cada perfil puede usar la que prefieras al exportar.</p>
      {error && <p className="error small" role="alert">{error}</p>}
      {cropping && <PhotoCropper file={cropping} onCancel={() => setCropping(null)} onDone={(p) => void add(p, cropping.name)} />}
    </div>
  );
}
