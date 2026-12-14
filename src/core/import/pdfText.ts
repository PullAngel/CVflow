/**
 * Text out of a PDF, locally. The library is passed in so tests can use its
 * Node build and the browser only downloads it when someone imports a PDF.
 */
type Pdfjs = typeof import("pdfjs-dist");
interface Piece { x: number; y: number; width: number; height: number; str: string }

const CUT_URL = /((?:https?:\/\/|www\.|linkedin\.com\/|github\.com\/)\S*[-/])\n(?=[\w%])/gi;

/**
 * A PDF stores pieces of text at positions, not lines. Pieces at the same
 * height make a line; a wide horizontal gap is kept as one, so a two-column
 * layout shows up to `looksScrambled`.
 */
function toLines(pieces: Piece[]): string[] {
  const rows: Piece[][] = [];
  for (const piece of [...pieces].sort((a, b) => b.y - a.y || a.x - b.x)) {
    const row = rows.at(-1);
    if (row && Math.abs(row[0].y - piece.y) <= piece.height / 2) row.push(piece);
    else rows.push([piece]);
  }
  return rows.map((row) => {
    let line = "";
    let end = 0;
    for (const p of row.sort((a, b) => a.x - b.x)) {
      const gap = p.x - end;
      if (line && gap > p.height * 3) line += "    ";
      else if (line && gap > p.height * 0.15 && !/\s$/.test(line)) line += " ";
      line += p.str;
      end = p.x + p.width;
    }
    return line.trim();
  }).filter(Boolean);
}

export async function pdfToText(data: ArrayBuffer, pdfjs: Pdfjs): Promise<string> {
  // The file comes from outside: never let the library evaluate code from it.
  const task = pdfjs.getDocument({ data: new Uint8Array(data), isEvalSupported: false });
  let doc;
  try {
    doc = await task.promise;
  } catch {
    throw new Error("No pude leer ese PDF. Puede estar dañado o protegido con contraseña.");
  }
  try {
    const pages: string[] = [];
    for (let n = 1; n <= doc.numPages; n++) {
      const content = await (await doc.getPage(n)).getTextContent();
      const pieces = content.items.flatMap((item) => ("str" in item && item.str.trim()
        ? [{ x: item.transform[4], y: item.transform[5], width: item.width, height: item.height || 10, str: item.str }]
        : []));
      // Rejoin an address the layout cut at a hyphen or slash.
      pages.push(toLines(pieces).join("\n").replace(CUT_URL, "$1"));
    }
    const text = pages.filter(Boolean).join("\n\n");
    if (!text) throw new Error("Ese PDF no tiene texto: parece una imagen escaneada. Pega el texto o sube el .docx.");
    return text;
  } finally {
    await task.destroy();
  }
}
