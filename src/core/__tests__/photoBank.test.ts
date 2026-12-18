/** The photo bank: several photos, one default, a different one allowed per profile; nothing is lost by changing. */
import { describe, expect, it } from "vitest";
import { addPhoto, cropSquare, photoBank, photoFor, removePhoto, setDefaultPhoto } from "../photo";
import { PersonalInfoSchema, ProfileSchema, ProfessionalBaseSchema } from "../domain/model";
import { buildResume } from "../tailor/buildResume";
import { redactBase } from "../prompt/PromptEngine";
import { PNG, pngOf } from "./fixtures";

const A = pngOf(70, 70, [200, 0, 0]);
const B = pngOf(70, 70, [0, 200, 0]);
const me = (photo = "") => PersonalInfoSchema.parse({ photo });

describe("banco de fotos", () => {
  it("la primera foto que se agrega queda como predeterminada", () => {
    const p = addPhoto(me(), A, "Formal");
    expect(p.photo).toBe(A);
    expect(photoBank(p).map((x) => x.name)).toEqual(["Formal"]);
  });

  it("agregar otra no cambia la predeterminada ni pierde la anterior", () => {
    const p = addPhoto(addPhoto(me(), A, "Formal"), B, "Casual");
    expect(p.photo).toBe(A);
    expect(photoBank(p)).toHaveLength(2);
  });

  it("la foto que ya tenía la persona antes del banco sigue ahí y no se pierde al agregar", () => {
    const p = addPhoto(me(A), B, "Nueva");
    expect(photoBank(p).map((x) => x.data)).toEqual([A, B]);
    expect(p.photo).toBe(A);
  });

  it("la misma imagen dos veces no se repite", () => {
    expect(photoBank(addPhoto(addPhoto(me(), A, "x"), A, "y"))).toHaveLength(1);
  });

  it("se puede cambiar la predeterminada entre las guardadas", () => {
    const p = addPhoto(addPhoto(me(), A, "A"), B, "B");
    const id = photoBank(p).find((x) => x.data === B)!.id;
    expect(setDefaultPhoto(p, id).photo).toBe(B);
  });

  it("quitar la predeterminada pasa a otra guardada; quitar la última deja sin foto", () => {
    let p = addPhoto(addPhoto(me(), A, "A"), B, "B");
    p = removePhoto(p, photoBank(p).find((x) => x.data === A)!.id);
    expect(p.photo).toBe(B);
    p = removePhoto(p, photoBank(p)[0].id);
    expect(p.photo).toBe("");
    expect(photoBank(p)).toHaveLength(0);
  });

  it("no acepta algo que no es una foto", () => {
    expect(() => addPhoto(me(), "http://x/y.png", "mala")).toThrow();
  });
});

describe("foto de cada perfil", () => {
  const personal = addPhoto(addPhoto(me(), A, "A"), B, "B");
  const base = ProfessionalBaseSchema.parse({ personal });
  const profile = (extra = {}) => ProfileSchema.parse({ id: "p", name: "P", createdAt: 1, updatedAt: 1, ...extra });

  it("sin elección usa la predeterminada", () => {
    expect(photoFor(personal, profile())).toBe(A);
    expect(buildResume(base, profile()).photo).toBe(A);
  });

  it("con otra elegida, usa esa", () => {
    const id = photoBank(personal).find((x) => x.data === B)!.id;
    expect(photoFor(personal, profile({ photoId: id }))).toBe(B);
    expect(buildResume(base, profile({ photoId: id })).photo).toBe(B);
  });

  it("si la elegida ya no está, vuelve a la predeterminada", () => {
    expect(photoFor(personal, profile({ photoId: "borrada" }))).toBe(A);
  });

  it("desmarcada, no sale ninguna", () => {
    expect(buildResume(base, profile({ showPhoto: false })).photo).toBeUndefined();
  });
});

describe("recorte", () => {
  it("sin zoom y centrado, el cuadrado más grande que cabe", () => {
    expect(cropSquare({ width: 400, height: 300, zoom: 1, x: 0.5, y: 0.5 })).toEqual({ sx: 50, sy: 0, side: 300 });
  });
  it("con zoom 2 toma la mitad del lado", () => {
    expect(cropSquare({ width: 300, height: 300, zoom: 2, x: 0.5, y: 0.5 })).toEqual({ sx: 75, sy: 75, side: 150 });
  });
  it("nunca se sale de la imagen, aunque se arrastre de más", () => {
    const r = cropSquare({ width: 300, height: 300, zoom: 2, x: 5, y: -5 });
    expect(r.sx + r.side).toBeLessThanOrEqual(300);
    expect(r.sy).toBe(0);
  });
});

describe("privacidad", () => {
  it("el banco de fotos nunca llega a lo que se envía a la IA", () => {
    const personal = addPhoto(me(), PNG, "Mi cara");
    const sent = JSON.stringify(redactBase(ProfessionalBaseSchema.parse({ personal })));
    expect(sent).not.toContain("base64");
    expect(sent).not.toContain("Mi cara");
  });
});
