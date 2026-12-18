/** Taking the photo out of a CV file the person uploads, on the device. */
import * as pdfjs from "pdfjs-dist/legacy/build/pdf.mjs";
import { describe, expect, it } from "vitest";
import { buildResume } from "../tailor/buildResume";
import { buildDemoBase, buildDemoProfiles } from "../demo/demoData";
import { pdfDefinition } from "../export/pdf";
import { buildDocx } from "../export/docxExport";
import { pdfImages, pdfPhoto } from "../import/pdfImages";
import { docxImages } from "../import/docxText";
import { pickPhotoCandidate } from "../photo";
import { mergeImport, buildDraft, ExtractedCvSchema } from "../import/cvImport";
import { inflateRawSync } from "node:zlib";
import { PNG, pngOf } from "./fixtures";

const withPhoto = (url: string) => ({ ...buildResume(buildDemoBase(), buildDemoProfiles()[0]), photo: url });

async function pdfBytes(s: ReturnType<typeof withPhoto>): Promise<ArrayBuffer> {
  const pdfMake = (await import("pdfmake/build/pdfmake")).default as any;
  const fonts = (await import("pdfmake/build/vfs_fonts")).default as any;
  pdfMake.vfs = fonts.pdfMake?.vfs ?? fonts.vfs;
  const data: Uint8Array = await new Promise((resolve) => pdfMake.createPdf(pdfDefinition(s)).getBuffer(resolve));
  return new Uint8Array(data).slice().buffer as ArrayBuffer;
}

describe("la foto dentro de un PDF", () => {
  it("encuentra la foto de la primera página con su tamaño", async () => {
    const found = await pdfImages(await pdfBytes(withPhoto(pngOf(96, 120))), pdfjs);
    const photo = pickPhotoCandidate(found);
    expect(photo).toBeDefined();
    expect([photo!.width, photo!.height]).toEqual([96, 120]);
  }, 30_000);

  it("un CV sin foto no devuelve candidatas", async () => {
    const s = buildResume(buildDemoBase(), buildDemoProfiles()[0]);
    expect(pickPhotoCandidate(await pdfImages(await pdfBytes(s as any), pdfjs))).toBeUndefined();
  }, 30_000);
});

describe("pdfPhoto: dibuja la foto antes de cerrar el documento", () => {
  // In the browser pdfjs hands over an ImageBitmap that dies with the document,
  // so the drawing has to happen inside, while it is still open.
  it("le pasa al dibujo la foto elegida y devuelve lo que dibujó", async () => {
    let closedWhenDrawn: boolean | null = null;
    let open = true;
    const spy = { ...pdfjs, getDocument: (o: any) => { const t = pdfjs.getDocument(o); const d = t.destroy.bind(t); t.destroy = async () => { open = false; return d(); }; return t; } } as any;
    const got = await pdfPhoto(await pdfBytes(withPhoto(pngOf(96, 120))), spy, (img) => { closedWhenDrawn = !open; return `${img.width}x${img.height}`; });
    expect(got).toBe("96x120");
    expect(closedWhenDrawn).toBe(false);
  }, 30_000);

  it("sin foto no dibuja nada", async () => {
    const s = buildResume(buildDemoBase(), buildDemoProfiles()[0]);
    let calls = 0;
    expect(await pdfPhoto(await pdfBytes(s as any), pdfjs, () => { calls++; return "x"; })).toBeNull();
    expect(calls).toBe(0);
  }, 30_000);
});

describe("la foto dentro de un .docx", () => {
  it("devuelve la imagen tal como se guardó", async () => {
    const { Packer } = await import("docx");
    const buf = await Packer.toBuffer(await buildDocx(withPhoto(pngOf(96, 96))));
    const images = await docxImages(new Uint8Array(buf).slice().buffer as ArrayBuffer, async (d) => new Uint8Array(inflateRawSync(d)));
    expect(images).toHaveLength(1);
    expect(images[0].mime).toBe("image/png");
    expect(Array.from(images[0].bytes.slice(0, 4))).toEqual([137, 80, 78, 71]);
  }, 30_000);
});

describe("importar con foto", () => {
  const draft = buildDraft(ExtractedCvSchema.parse({}), { fullName: "", email: "", phone: "", links: [] }, "");
  it("la foto elegida entra en la Base", () => {
    expect(mergeImport(buildDemoBase(), draft, new Set(), { photo: PNG }).personal.photo).toBe(PNG);
  });
  it("sin elegirla, la Base conserva la que tenía", () => {
    const base = buildDemoBase(); base.personal.photo = PNG;
    expect(mergeImport(base, draft, new Set()).personal.photo).toBe(PNG);
  });
  it("lo que no es una imagen válida no entra", () => {
    expect(mergeImport(buildDemoBase(), draft, new Set(), { photo: "https://sitio.test/x.jpg" }).personal.photo).toBe("");
  });
});
