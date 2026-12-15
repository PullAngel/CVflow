/** Every export goes through one seam, so a host that cannot download can take over. */
import { afterEach, describe, expect, it } from "vitest";
import { downloadMarkdown } from "../export";
import { buildResume } from "../tailor/buildResume";
import { buildDemoBase, buildDemoProfiles } from "../demo/demoData";
import { resetFileSaver, setFileSaver } from "../export/save";

afterEach(resetFileSaver);

describe("guardar archivos", () => {
  it("un export llega al guardador del entorno con su nombre y contenido", async () => {
    const saved: { name: string; text: string }[] = [];
    setFileSaver(async (name, blob) => { saved.push({ name, text: await blob.text() }); });
    const snapshot = buildResume(buildDemoBase(), buildDemoProfiles()[0]);
    await downloadMarkdown(snapshot, "Mi CV");
    expect(saved).toHaveLength(1);
    expect(saved[0].name).toBe("Mi-CV.md");
    expect(saved[0].text).toContain(snapshot.fullName);
  });
});
