import { describe, expect, it } from "vitest";
import * as pdfjs from "pdfjs-dist/legacy/build/pdf.mjs";
import { pdfToText } from "../import/pdfText";
import { looksScrambled } from "../import/cvImport";

/** A real, minimal PDF: each entry is a piece of text at (x, y). */
function pdf(pieces: [number, number, string][]): ArrayBuffer {
  const stream = pieces.map(([x, y, t]) => `BT /F1 10 Tf ${x} ${y} Td (${t}) Tj ET`).join("\n");
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 600 800] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>",
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
  ];
  const body = objects.map((o, i) => `${i + 1} 0 obj\n${o}\nendobj\n`).join("");
  const text = `%PDF-1.4\n${body}trailer\n<< /Root 1 0 R >>\n%%EOF`;
  return new Uint8Array(Buffer.from(text, "latin1")).buffer as ArrayBuffer;
}

describe("lectura de PDF", () => {
  it("arma los renglones de arriba a abajo y de izquierda a derecha", async () => {
    const text = await pdfToText(pdf([
      [40, 700, "Analista QA"], [40, 720, "Ana Perez"], [40, 680, "Automatice"], [105, 680, "pruebas"],
    ]), pdfjs);
    expect(text).toBe("Ana Perez\nAnalista QA\nAutomatice pruebas");
  });

  it("dos columnas quedan separadas por un hueco que el aviso detecta", async () => {
    const rows = Array.from({ length: 10 }, (_, i): [number, number, string][] => [
      [40, 700 - i * 20, "Automatice pruebas para clientes"], [350, 700 - i * 20, "Manejo avanzado de redes Linux"],
    ]).flat();
    expect(looksScrambled(await pdfToText(pdf(rows), pdfjs))).toBe(true);
  });

  it("un enlace partido en dos renglones vuelve entero, sin unir palabras sueltas", async () => {
    const text = await pdfToText(pdf([
      [40, 720, "LinkedIn: https://linkedin.com/in/ana-"], [40, 705, "perez"], [40, 690, "Pruebas end-to-"], [40, 675, "end"],
    ]), pdfjs);
    expect(text).toBe("LinkedIn: https://linkedin.com/in/ana-perez\nPruebas end-to-\nend");
  });

  it("un PDF sin texto se explica en vez de devolver vacío", async () => {
    await expect(pdfToText(pdf([]), pdfjs)).rejects.toThrow(/imagen/);
  });
});
