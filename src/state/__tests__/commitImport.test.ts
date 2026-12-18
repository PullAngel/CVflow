/** Saving an import keeps a copy first, saves the profiles it touched, and can be undone. */
import { beforeEach, describe, expect, it } from "vitest";
import { useApp } from "../store";
import { useMemoryStorage } from "../../core/storage/db";
import { buildDemoBase, buildDemoProfiles } from "../../core/demo/demoData";
import { buildDraft, ExtractedCvSchema } from "../../core/import/cvImport";
import { applyImport, defaultDecisions, matchCandidates } from "../../core/import/importPlan";

beforeEach(async () => { useMemoryStorage(); await useApp.getState().wipeEverything(); });

const run = async (pick: (ids: string[]) => Parameters<typeof applyImport>[3]["destination"]) => {
  const st = useApp.getState();
  await st.setBase(buildDemoBase());
  for (const p of buildDemoProfiles()) await st.saveProfile(p);
  const draft = buildDraft(ExtractedCvSchema.parse({ experiences: [{ role: "Tester", company: "Globex", achievements: [] }] }),
    { fullName: "", email: "", phone: "", links: [] }, "Tester Globex");
  const { base, profiles } = useApp.getState();
  const destination = pick(profiles.map((p) => p.id));
  const result = applyImport(base, profiles, draft, {
    decisions: defaultDecisions(matchCandidates(base, draft.candidates)), destination, replacePersonal: false,
  });
  await st.commitImport(result, "Antes de importar un CV");
  return result;
};

describe("guardar una importación", () => {
  it("deja un punto de restauración con lo anterior y guarda lo nuevo", async () => {
    await run(() => ({ kind: "general" }));
    const st = useApp.getState();
    expect(st.base.experiences.some((e) => e.company === "Globex")).toBe(true);
    expect(st.restorePoints[0].reason).toBe("Antes de importar un CV");
    expect(st.restorePoints[0].base.experiences).toHaveLength(buildDemoBase().experiences.length);
    expect(st.base.experiences).toHaveLength(buildDemoBase().experiences.length + 1);
  });

  it("a un perfil nuevo: se crea, queda seleccionado y se puede deshacer entero", async () => {
    const result = await run(() => ({ kind: "new-profile", name: "Infra", onlyThis: true }));
    let st = useApp.getState();
    expect(st.profiles.find((p) => p.name === "Infra")?.id).toBe(result.newProfileId);
    expect(st.selectedProfileId).toBe(result.newProfileId);
    await st.restoreFromPoint(st.restorePoints[0].id);
    st = useApp.getState();
    expect(st.profiles.some((p) => p.name === "Infra")).toBe(false);
    expect(st.base.experiences.some((e) => e.company === "Globex")).toBe(false);
  });

  it("a un solo perfil: los otros se guardan con lo nuevo oculto", async () => {
    let chosen = "";
    await run((ids) => { chosen = ids[0]; return { kind: "profile", profileId: chosen }; });
    const other = useApp.getState().profiles.find((p) => p.id !== chosen)!;
    expect(other.overrides.some((o) => !o.include)).toBe(true);
    expect(useApp.getState().profiles.find((p) => p.id === chosen)!.overrides.some((o) => !o.include)).toBe(false);
  });
});

describe("deshacer la última importación", () => {
  it("queda en el store con su punto, sobrevive al cambio de pestaña y deshace ese punto", async () => {
    await run(() => ({ kind: "general" }));
    let st = useApp.getState();
    const pointId = st.lastImport?.pointId;
    expect(pointId).toBe(st.restorePoints[0].id);
    st.describeLastImport("Listo: 1 nueva.");
    // A newer point (photo, demo...) must not make undo restore the wrong copy.
    await st.savePoint("Otro cambio después");
    st = useApp.getState();
    expect(st.lastImport?.message).toBe("Listo: 1 nueva.");
    await st.undoLastImport();
    st = useApp.getState();
    expect(st.lastImport).toBeNull();
    expect(st.base.experiences.some((e) => e.company === "Globex")).toBe(false);
  });

  it("si se borra su punto, el aviso desaparece", async () => {
    await run(() => ({ kind: "general" }));
    const st = useApp.getState();
    await st.deletePoint(st.lastImport!.pointId);
    expect(useApp.getState().lastImport).toBeNull();
  });
});
