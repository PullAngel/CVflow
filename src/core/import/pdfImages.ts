/**
 * The pictures on the first page of a PDF, for finding the person's photo.
 * The library is passed in (as in pdfText) so tests use its Node build. What
 * comes back is what pdfjs decoded; drawing it is the interface's job.
 */
import { pickPhotoCandidate, type ImageCandidate } from "../photo";

type Pdfjs = typeof import("pdfjs-dist");
export interface PdfImage extends ImageCandidate { raw: unknown }

const WAIT_MS = 3000;

/**
 * Opens the PDF, collects the first page's pictures and hands them to `use`
 * while the document is still open: in the browser pdfjs gives an ImageBitmap
 * that is detached the moment the document is destroyed.
 */
async function withFirstPageImages<R>(data: ArrayBuffer, pdfjs: Pdfjs, use: (images: PdfImage[]) => R, empty: R): Promise<R> {
  const task = pdfjs.getDocument({ data: new Uint8Array(data), isEvalSupported: false });
  try {
    const doc = await task.promise;
    const page = await doc.getPage(1);
    const ops = await page.getOperatorList();
    const { OPS } = pdfjs;
    const images: PdfImage[] = [];
    for (let i = 0; i < ops.fnArray.length && images.length < 12; i++) {
      const fn = ops.fnArray[i];
      let raw: any;
      if (fn === OPS.paintInlineImageXObject) raw = ops.argsArray[i][0];
      else if (fn === OPS.paintImageXObject) {
        const id = ops.argsArray[i][0] as string;
        raw = await new Promise((resolve) => {
          const timer = setTimeout(() => resolve(null), WAIT_MS);
          try { page.objs.get(id, (o: unknown) => { clearTimeout(timer); resolve(o); }); } catch { clearTimeout(timer); resolve(null); }
        });
      }
      if (raw && raw.width > 0 && raw.height > 0) images.push({ page: 1, width: raw.width, height: raw.height, raw });
    }
    return use(images);
  } catch {
    return empty; // an unreadable file has no photo; the text import reports the real problem
  } finally {
    await task.destroy();
  }
}

/** Sizes of the first page's pictures. Their `raw` is only good for reading sizes: the document is closed. */
export function pdfImages(data: ArrayBuffer, pdfjs: Pdfjs): Promise<PdfImage[]> {
  return withFirstPageImages(data, pdfjs, (images) => images, []);
}

/** The person's photo, drawn by `draw` (the interface's canvas) before the document closes; null if there is none. */
export function pdfPhoto<T>(data: ArrayBuffer, pdfjs: Pdfjs, draw: (image: PdfImage) => T | null): Promise<T | null> {
  return withFirstPageImages(data, pdfjs, (images) => {
    const best = pickPhotoCandidate(images);
    return best ? draw(best) : null;
  }, null);
}
