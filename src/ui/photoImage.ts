/** Turning a picture into the small square JPEG the Base keeps. Needs a canvas, so it lives here and not in core. */
import { PHOTO_SIDE, fitSquare, isPhoto, pickPhotoCandidate } from "../core/photo";
import { pdfImages } from "../core/import/pdfImages";
import { docxImages } from "../core/import/docxText";

function toJpeg(source: CanvasImageSource, width: number, height: number): string {
  const { sx, sy, side } = fitSquare(width, height);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = PHOTO_SIDE;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fff"; // a transparent picture would turn black as JPEG
  ctx.fillRect(0, 0, PHOTO_SIDE, PHOTO_SIDE);
  ctx.drawImage(source, sx, sy, side, side, 0, 0, PHOTO_SIDE, PHOTO_SIDE);
  const url = canvas.toDataURL("image/jpeg", 0.82);
  if (!isPhoto(url)) throw new Error("No pude preparar esa imagen. Prueba con otra foto.");
  return url;
}

/** From a file the person picks. */
export async function fileToPhoto(file: Blob): Promise<string> {
  let bitmap: ImageBitmap;
  try { bitmap = await createImageBitmap(file); } catch { throw new Error("Ese archivo no es una imagen que pueda leer. Usa JPG, PNG o WebP."); }
  try { return toJpeg(bitmap, bitmap.width, bitmap.height); } finally { bitmap.close(); }
}

/** pdfjs hands over either a decoded bitmap or raw pixels (RGB or RGBA). */
function rawToPhoto(raw: any): string | null {
  if (raw.bitmap) return toJpeg(raw.bitmap, raw.width, raw.height);
  const { width, height, data, kind } = raw as { width: number; height: number; data?: Uint8ClampedArray; kind?: number };
  if (!data || (kind !== 2 && kind !== 3)) return null;
  const rgba = new Uint8ClampedArray(width * height * 4);
  for (let i = 0, j = 0; i < width * height; i++) {
    rgba[j++] = data[i * (kind === 3 ? 4 : 3)];
    rgba[j++] = data[i * (kind === 3 ? 4 : 3) + 1];
    rgba[j++] = data[i * (kind === 3 ? 4 : 3) + 2];
    rgba[j++] = kind === 3 ? data[i * 4 + 3] : 255;
  }
  const canvas = document.createElement("canvas");
  canvas.width = width; canvas.height = height;
  canvas.getContext("2d")!.putImageData(new ImageData(rgba, width, height), 0, 0);
  return toJpeg(canvas, width, height);
}

/** The photo inside a CV the person uploaded, or null. Never throws: a CV without a photo is normal. */
export async function photoFromCvFile(file: File): Promise<string | null> {
  try {
    const name = file.name.toLowerCase();
    if (name.endsWith(".pdf")) {
      const pdfjs = await import("pdfjs-dist");
      pdfjs.GlobalWorkerOptions.workerSrc = (await import("pdfjs-dist/build/pdf.worker.min.mjs?url")).default;
      const best = pickPhotoCandidate(await pdfImages(await file.arrayBuffer(), pdfjs));
      return best ? rawToPhoto(best.raw) : null;
    }
    if (name.endsWith(".docx")) {
      const sized = await Promise.all((await docxImages(await file.arrayBuffer())).map(async (img) => {
        const bitmap = await createImageBitmap(new Blob([img.bytes as BlobPart], { type: img.mime }));
        return { page: 1, width: bitmap.width, height: bitmap.height, bitmap };
      }));
      const best = pickPhotoCandidate(sized);
      const url = best ? toJpeg(best.bitmap, best.width, best.height) : null;
      sized.forEach((i) => i.bitmap.close());
      return url;
    }
  } catch { /* no photo found */ }
  return null;
}
