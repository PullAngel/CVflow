/**
 * The pictures on the first page of a PDF, for finding the person's photo.
 * The library is passed in (as in pdfText) so tests use its Node build. What
 * comes back is what pdfjs decoded; drawing it is the interface's job.
 */
import type { ImageCandidate } from "../photo";

type Pdfjs = typeof import("pdfjs-dist");
export interface PdfImage extends ImageCandidate { raw: unknown }

const WAIT_MS = 3000;

export async function pdfImages(data: ArrayBuffer, pdfjs: Pdfjs): Promise<PdfImage[]> {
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
    return images;
  } catch {
    return []; // an unreadable file has no photo; the text import reports the real problem
  } finally {
    await task.destroy();
  }
}
