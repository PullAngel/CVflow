/** Switching the photo on or off for a profile changes the CV being reviewed, and sticks. */
import { beforeEach, describe, expect, it } from "vitest";
import { useApp } from "../store";
import { useMemoryStorage } from "../../core/storage/db";
import { buildDemoBase, buildDemoProfiles } from "../../core/demo/demoData";
import { buildResume } from "../../core/tailor/buildResume";
import { PersonalInfoSchema } from "../../core/domain/model";
import { PNG, pngOf } from "../../core/__tests__/fixtures";
import { addPhoto, photoBank } from "../../core/photo";

const setup = async () => {
  useMemoryStorage();
  await useApp.getState().init();
  const base = { ...buildDemoBase(), personal: PersonalInfoSchema.parse({ ...buildDemoBase().personal, photo: PNG }) };
  const profile = buildDemoProfiles()[0];
  await useApp.getState().setBase(base);
  await useApp.getState().saveProfile(profile);
  const snapshot = buildResume(base, profile);
  useApp.setState((s) => { s.session.baseSnapshot = snapshot; s.session.finalSnapshot = structuredClone(snapshot); });
  return profile;
};

beforeEach(async () => { useMemoryStorage(); await useApp.getState().wipeEverything(); });

describe("foto por perfil", () => {
  it("desmarcarla la saca del CV en revisión y queda guardada en el perfil", async () => {
    const profile = await setup();
    expect(useApp.getState().session.finalSnapshot?.photo).toBe(PNG);
    await useApp.getState().setProfilePhoto(profile.id, false);
    const st = useApp.getState();
    expect(st.session.finalSnapshot?.photo).toBeUndefined();
    expect(st.session.baseSnapshot?.photo).toBeUndefined();
    expect(st.profiles.find((p) => p.id === profile.id)?.showPhoto).toBe(false);
  });

  it("volver a marcarla la devuelve", async () => {
    const profile = await setup();
    await useApp.getState().setProfilePhoto(profile.id, false);
    await useApp.getState().setProfilePhoto(profile.id, true);
    expect(useApp.getState().session.finalSnapshot?.photo).toBe(PNG);
  });
});

describe("foto elegida por perfil", () => {
  it("cambiarla actualiza el CV en revisión y se recuerda en el perfil", async () => {
    const profile = await setup();
    const other = pngOf(70, 70, [0, 0, 200]);
    await useApp.getState().setBase({ ...useApp.getState().base, personal: addPhoto(useApp.getState().base.personal, other, "Otra") });
    const id = photoBank(useApp.getState().base.personal).find((p) => p.data === other)!.id;
    await useApp.getState().setProfilePhotoId(profile.id, id);
    expect(useApp.getState().session.finalSnapshot?.photo).toBe(other);
    expect(useApp.getState().profiles.find((p) => p.id === profile.id)?.photoId).toBe(id);
    await useApp.getState().setProfilePhotoId(profile.id, undefined);
    expect(useApp.getState().session.finalSnapshot?.photo).toBe(PNG);
  });
});
