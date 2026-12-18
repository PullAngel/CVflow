/** Before anything that rewrites the Base, a copy is kept; going back returns every field. */
import { beforeEach, describe, expect, it } from "vitest";
import { useApp } from "../store";
import { useMemoryStorage } from "../../core/storage/db";
import { buildDemoBase, buildDemoProfiles } from "../../core/demo/demoData";
import { createBackup, importBackup } from "../../core/storage/backup";
import { MAX_POINTS } from "../../core/restore";

beforeEach(async () => { useMemoryStorage(); await useApp.getState().wipeEverything(); });

const seed = async () => {
  const st = useApp.getState();
  await st.setBase(buildDemoBase());
  for (const p of buildDemoProfiles()) await st.saveProfile(p);
};

describe("puntos de restauración", () => {
  it("volver a un punto devuelve la Base y los perfiles tal como estaban", async () => {
    await seed();
    const before = structuredClone(useApp.getState().base);
    await useApp.getState().savePoint("Antes de importar");
    await useApp.getState().setBase({ ...before, experiences: [], personal: { ...before.personal, fullName: "Otra Persona", photo: "" } });
    await useApp.getState().removeProfile(useApp.getState().profiles[0].id);

    const point = useApp.getState().restorePoints[0];
    await useApp.getState().restoreFromPoint(point.id);

    const st = useApp.getState();
    expect(st.base.experiences).toEqual(before.experiences);
    expect(st.base.personal.fullName).toBe(before.personal.fullName);
    expect(st.profiles).toHaveLength(buildDemoProfiles().length);
  });

  it("volver también guarda un punto del estado que se deja, para poder rehacer", async () => {
    await seed();
    await useApp.getState().savePoint("A");
    await useApp.getState().setBase({ ...useApp.getState().base, experiences: [] });
    await useApp.getState().restoreFromPoint(useApp.getState().restorePoints[0].id);
    expect(useApp.getState().restorePoints[0].reason).toMatch(/Antes de volver/);
    expect(useApp.getState().restorePoints[0].base.experiences).toHaveLength(0);
  });

  it("se conservan solo los últimos puntos, el más nuevo primero", async () => {
    await seed();
    for (let i = 0; i < MAX_POINTS + 3; i++) await useApp.getState().savePoint(`p${i}`);
    const points = useApp.getState().restorePoints;
    expect(points).toHaveLength(MAX_POINTS);
    expect(points[0].reason).toBe(`p${MAX_POINTS + 2}`);
  });

  it("sobreviven al reiniciar y viajan en el respaldo", async () => {
    await seed();
    await useApp.getState().savePoint("guardado");
    await useApp.getState().init();
    expect(useApp.getState().restorePoints.map((p) => p.reason)).toContain("guardado");
    const backup = await createBackup();
    expect(backup.restorePoints?.length).toBe(1);
    await useApp.getState().wipeEverything();
    expect((await importBackup(JSON.stringify(backup))).ok).toBe(true);
    await useApp.getState().init();
    expect(useApp.getState().restorePoints).toHaveLength(1);
  });

  it("un respaldo anterior, sin puntos, sigue entrando", async () => {
    await seed();
    const { restorePoints: _drop, ...old } = await createBackup();
    expect((await importBackup(JSON.stringify(old))).ok).toBe(true);
  });
});
