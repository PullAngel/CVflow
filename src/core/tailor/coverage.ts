/**
 * Where each requirement ended up in the final CV. Measured on the document
 * that will be exported, after every change, not on the plan.
 */
import type { ResumeSnapshot } from "../domain/model";
import type { Row } from "../match/matrix";
import { namesOf } from "../match/requirements";
import { says } from "../match/words";

export type Place = "logro" | "resumen" | "habilidades" | "formación" | "no aparece";
export interface Covered { row: Row; place: Place; text: string }

export function coverage(s: ResumeSnapshot, rows: Row[]): Covered[] {
  const find = (names: string[]): { place: Place; text: string } => {
    const hit = (texts: string[]) => texts.find((t) => t && names.some((n) => says(t, n)));
    const of = (ids: string[]) => s.sections.filter((x) => ids.includes(x.sectionId));
    const work = of(["experience", "projects", "activities"]).flatMap((x) => x.items.flatMap((i) => [...i.bullets, i.body, i.title, i.meta]));
    const places: [Place, string[]][] = [
      ["logro", work],
      ["resumen", [s.headline, ...of(["summary"]).flatMap((x) => x.items.map((i) => i.body))]],
      ["habilidades", of(["skills", "languages"]).flatMap((x) => x.inline)],
      ["formación", of(["education", "courses", "certifications"]).flatMap((x) => x.items.map((i) => `${i.title} ${i.subtitle}`))],
    ];
    for (const [place, texts] of places) { const text = hit(texts); if (text) return { place, text }; }
    return { place: "no aparece", text: "" };
  };
  return rows.filter((r) => r.req.area === "habilidad" && r.verdict === "cumple").map((row) => {
    const found = find(namesOf(row.req));
    // A longer request met by a line that says it in other words: look for the line itself.
    if (found.place === "no aparece" && row.proof) {
      const again = find([row.proof.text]);
      if (again.place !== "no aparece") return { row, ...again };
    }
    return { row, ...found };
  });
}
