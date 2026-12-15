/** How the exported CV looks to a person: photo, readable links, grouped skills, nothing cut in the middle. */
import { describe, expect, it } from "vitest";
import { buildResume } from "../tailor/buildResume";
import { buildDemoBase, buildDemoProfiles } from "../demo/demoData";
import { contactParts, displayUrl, groupedLines } from "../export/format";
import { pdfDefinition } from "../export/pdf";
import { buildDocx } from "../export/docxExport";
import { PNG } from "./fixtures";
import type { ResumeSnapshot } from "../domain/model";

const snap = (): ResumeSnapshot => buildResume(buildDemoBase(), buildDemoProfiles()[0]);
const withLinks = (): ResumeSnapshot => ({
  ...snap(),
  links: [{ id: "l", label: "LinkedIn", url: "https://www.linkedin.com/in/ana-perez/", kind: "linkedin" }],
});
const flat = (node: any): any[] => (Array.isArray(node) ? node.flatMap(flat) : node && typeof node === "object" ? [node, ...Object.values(node).flatMap(flat)] : []);

describe("direcciones legibles", () => {
  it("se muestran sin protocolo, sin www y sin barra final", () => {
    expect(displayUrl("https://www.linkedin.com/in/ana-perez/")).toBe("linkedin.com/in/ana-perez");
    expect(displayUrl("http://github.com/x")).toBe("github.com/x");
  });
  it("cada enlace conserva su dirección completa para poder tocarlo", () => {
    const parts = contactParts(withLinks());
    expect(parts.at(-1)).toEqual({ text: "LinkedIn: linkedin.com/in/ana-perez", url: "https://www.linkedin.com/in/ana-perez/" });
  });
});

describe("habilidades por grupo", () => {
  it("separa la etiqueta del grupo de sus valores", () => {
    const skills = snap().sections.find((s) => s.sectionId === "skills")!;
    const rows = groupedLines(skills, " · ");
    expect(rows.length).toBeGreaterThan(0);
    for (const r of rows) expect(r.label === "" || skills.groups![r.text.split(" · ")[0].toLowerCase()] === r.label).toBe(true);
  });
});

describe("PDF", () => {
  it("lleva la foto solo si el CV la tiene", () => {
    const has = (s: ResumeSnapshot) => flat(pdfDefinition(s).content).some((n) => typeof n.image === "string");
    expect(has(snap())).toBe(false);
    expect(has({ ...snap(), photo: PNG })).toBe(true);
  });
  it("los enlaces del encabezado se pueden tocar", () => {
    expect(flat(pdfDefinition(withLinks()).content).some((n) => n.link === "https://www.linkedin.com/in/ana-perez/")).toBe(true);
  });
  it("cada título de sección viaja pegado a su primer elemento", () => {
    const content = pdfDefinition(snap()).content as any[];
    const titles = content.filter((n) => n.stack?.[0]?.style === "sectionTitle");
    expect(titles.length).toBe(snap().sections.length);
    for (const t of titles) expect(t.unbreakable).toBe(true);
  });
});

describe("DOCX", () => {
  it("lleva la imagen solo si el CV tiene foto", async () => {
    const { Packer } = await import("docx");
    const zip = async (s: ResumeSnapshot) => Buffer.from(await Packer.toBuffer(await buildDocx(s))).toString("latin1");
    expect(await zip(snap())).not.toContain("word/media/");
    expect(await zip({ ...snap(), photo: PNG })).toContain("word/media/");
  }, 30_000);
});
