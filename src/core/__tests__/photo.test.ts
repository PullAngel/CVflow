/** The profile photo: stays on the device, goes only into the CV file, and can be switched off per profile. */
import { describe, expect, it } from "vitest";
import { fitSquare, isPhoto, pickPhotoCandidate } from "../photo";
import { buildResume } from "../tailor/buildResume";
import { buildDemoBase, buildDemoProfiles } from "../demo/demoData";
import { buildAnalysisPrompt, buildProposalPrompt, redactSnapshot } from "../prompt/PromptEngine";
import { PersonalInfoSchema } from "../domain/model";

import { PNG } from "./fixtures";

describe("fitSquare", () => {
  it("recorta al cuadrado más grande, con un poco de sesgo hacia arriba (la cara)", () => {
    expect(fitSquare(600, 800)).toEqual({ sx: 0, sy: 50, side: 600 });
    expect(fitSquare(800, 600)).toEqual({ sx: 100, sy: 0, side: 600 });
    expect(fitSquare(500, 500)).toEqual({ sx: 0, sy: 0, side: 500 });
  });
});

describe("isPhoto", () => {
  it("acepta una imagen en data URL y rechaza lo demás", () => {
    expect(isPhoto(PNG)).toBe(true);
    expect(isPhoto("")).toBe(false);
    expect(isPhoto("https://sitio.test/yo.jpg")).toBe(false);
    expect(isPhoto("data:text/html;base64,PGI+")).toBe(false);
    expect(isPhoto("data:image/svg+xml;base64,PHN2Zz4=")).toBe(false);
  });
  it("rechaza una imagen demasiado pesada para guardarse en cada versión", () => {
    expect(isPhoto("data:image/jpeg;base64," + "A".repeat(200_000))).toBe(false);
  });
});

describe("pickPhotoCandidate", () => {
  const img = (width: number, height: number, page = 1) => ({ width, height, page });
  it("elige el retrato más grande de la primera página", () => {
    const best = img(400, 500);
    expect(pickPhotoCandidate([img(32, 32), img(300, 300), best, img(1200, 200), img(600, 600, 2)])).toBe(best);
  });
  it("ignora logos chicos, banners anchos y lo que no está en la primera página", () => {
    expect(pickPhotoCandidate([img(40, 40), img(1000, 120), img(500, 500, 2)])).toBeUndefined();
  });
});

describe("la foto en el CV", () => {
  const base = () => ({ ...buildDemoBase(), personal: PersonalInfoSchema.parse({ ...buildDemoBase().personal, photo: PNG }) });
  const profile = buildDemoProfiles()[0];

  it("sale en el CV si hay foto y el perfil la usa", () => {
    expect(buildResume(base(), profile).photo).toBe(PNG);
  });
  it("no sale si el perfil la desmarca", () => {
    expect(buildResume(base(), { ...profile, showPhoto: false }).photo).toBeUndefined();
  });
  it("no sale si no hay foto", () => {
    expect(buildResume(buildDemoBase(), profile).photo).toBeUndefined();
  });

  it("nunca llega a la IA: ni en el CV ni en la base, mirando el texto final de los prompts", () => {
    const b = base();
    const snap = buildResume(b, profile);
    expect(redactSnapshot(snap)).not.toHaveProperty("photo");
    const job = { id: "j", rawText: "Buscamos QA", company: "", website: "", url: "", personalNotes: "", createdAt: 0 } as any;
    const texts = [
      buildAnalysisPrompt(job, b, profile),
      buildProposalPrompt(snap, {} as any, profile, ""),
    ].map((m) => m.map((x) => x.content).join("\n"));
    for (const t of texts) { expect(t).not.toContain("data:image"); expect(t).not.toContain(PNG.slice(30, 60)); }
  });
});
