/** Downloads inside a Claude artifact go through the host's own call. */
import { describe, expect, it } from "vitest";
import { makeArtifactSaver } from "../export/artifactSaver";

const blob = new Blob(["hola"]);
const host = (save: (r: { filename: string; data: Blob }) => Promise<unknown> | undefined) =>
  ({ use: async (name: string) => (name === "downloads" ? { save } : null) });

describe("guardar desde el artefacto", () => {
  it("entrega el archivo con su nombre", async () => {
    const got: { filename: string; data: Blob }[] = [];
    await makeArtifactSaver(host(async (r) => { got.push(r); return { status: "saved" }; }))("cv.pdf", blob);
    expect(got).toEqual([{ filename: "cv.pdf", data: blob }]);
  });

  it("si la persona dice que no, no es un error", async () => {
    await expect(makeArtifactSaver(host(async () => { throw { code: "declined", message: "x" }; }))("cv.pdf", blob))
      .resolves.toBeUndefined();
  });

  it.each([
    ["host_unavailable", /navegador|computadora/i],
    ["rate_limited", /espera/i],
    ["rejected_extension", /formato/i],
    ["lo_que_sea", /no pude guardar/i],
  ])("%s se explica en castellano", async (code, message) => {
    await expect(makeArtifactSaver(host(async () => { throw { code, message: "x" }; }))("cv.pdf", blob))
      .rejects.toThrow(message);
  });

  it("sin la capacidad de descargas, lo dice y sugiere copiar", async () => {
    await expect(makeArtifactSaver({ use: async () => null })("cv.pdf", blob)).rejects.toThrow(/copiar/i);
    await expect(makeArtifactSaver(undefined)("cv.pdf", blob)).rejects.toThrow(/copiar/i);
  });
});
