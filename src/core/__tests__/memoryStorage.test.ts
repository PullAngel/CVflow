/** When the browser refuses IndexedDB, the same storage API works from memory. */
import { beforeEach, describe, expect, it } from "vitest";
import * as store from "../storage/db";
import { createBackup, importBackup } from "../storage/backup";
import { ProfileSchema, VersionSchema } from "../domain/model";
import { buildDemoBase, buildDemoProfiles } from "../demo/demoData";
import { buildResume } from "../tailor/buildResume";

const base = buildDemoBase();
const [qa, en] = buildDemoProfiles();
const snapshot = buildResume(base, qa);
const version = (id: string, profileId: string, createdAt: number) =>
  VersionSchema.parse({ id, profileId, profileName: "x", label: id, createdAt, snapshot });

beforeEach(async () => {
  store.useMemoryStorage();
  await store.wipeAllData();
});

describe("guardar en memoria", () => {
  it("la base vuelve igual que se guardó", async () => {
    await store.saveBase(base);
    expect((await store.loadBase()).personal.fullName).toBe(base.personal.fullName);
  });

  it("los perfiles salen por nombre y se pueden borrar con sus versiones", async () => {
    await store.saveProfile(ProfileSchema.parse({ ...en, name: "Zeta" }));
    await store.saveProfile(ProfileSchema.parse({ ...qa, name: "Alfa" }));
    expect((await store.listProfiles()).map((p) => p.name)).toEqual(["Alfa", "Zeta"]);

    await store.saveVersion(version("v1", qa.id, 1));
    await store.saveVersion(version("v2", en.id, 2));
    await store.deleteProfile(qa.id);
    expect((await store.listVersions()).map((v) => v.id)).toEqual(["v2"]);
  });

  it("las versiones salen de la más nueva a la más vieja", async () => {
    for (const [id, at] of [["a", 1], ["c", 3], ["b", 2]] as const) await store.saveVersion(version(id, qa.id, at));
    expect((await store.listVersions()).map((v) => v.id)).toEqual(["c", "b", "a"]);
    expect((await store.getVersion("b"))?.id).toBe("b");
  });

  it("borrar todo deja vacío", async () => {
    await store.saveBase(base);
    await store.saveProfile(qa);
    await store.wipeAllData();
    expect(await store.listProfiles()).toEqual([]);
    expect((await store.loadBase()).experiences).toEqual([]);
  });

  it("un respaldo sale y vuelve a entrar completo", async () => {
    await store.saveBase(base);
    await store.saveProfile(qa);
    await store.saveVersion(version("v1", qa.id, 1));
    const json = JSON.stringify(await createBackup());
    await store.wipeAllData();
    expect(await importBackup(json)).toEqual({ ok: true });
    expect((await store.listProfiles()).map((p) => p.id)).toEqual([qa.id]);
    expect((await store.listVersions()).map((v) => v.id)).toEqual(["v1"]);
    expect((await store.loadBase()).experiences.length).toBe(base.experiences.length);
  });
});
