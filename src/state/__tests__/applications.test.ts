/** The store keeps, for each application, its own copy of the résumé that was exported. */
import { beforeEach, describe, expect, it } from "vitest";
import { useApp } from "../store";
import { useMemoryStorage } from "../../core/storage/db";
import { createBackup, importBackup } from "../../core/storage/backup";
import { buildDemoBase, buildDemoProfiles } from "../../core/demo/demoData";
import { buildResume } from "../../core/tailor/buildResume";
import { JobAnalysisSchema, JobPostingSchema } from "../../core/domain/model";

const setup = async () => {
  useMemoryStorage();
  await useApp.getState().init();
  const base = buildDemoBase();
  const profile = buildDemoProfiles()[0];
  const snapshot = buildResume(base, profile);
  useApp.setState((s) => {
    s.profiles = [profile];
    s.selectedProfileId = profile.id;
    s.session.job = JobPostingSchema.parse({ id: "j", rawText: "texto", company: "Acme", url: "https://acme.com/jobs/1", createdAt: 0 });
    s.session.analysis = JobAnalysisSchema.parse({ roleTitle: "QA Engineer" });
    s.session.finalSnapshot = snapshot;
  });
  return { snapshot };
};

beforeEach(async () => { useMemoryStorage(); await useApp.getState().wipeEverything(); });

describe("copia del CV por postulación", () => {
  it("al guardar la versión, la postulación queda con una copia del CV usado", async () => {
    const { snapshot } = await setup();
    const versionId = await useApp.getState().saveCurrentVersion();
    const [app] = useApp.getState().applications;
    expect(app.company).toBe("Acme");
    expect(app.role).toBe("QA Engineer");
    expect(app.versionId).toBe(versionId);
    expect(app.cvCopy?.headline).toBe(snapshot.headline);
    expect(app.status).toBe("preparando");
  });

  it("sin análisis, el puesto sale del título que leyó el aviso", async () => {
    await setup();
    useApp.setState((s) => {
      s.session.analysis = null;
      s.session.job.reading = { sig: "x", postedAt: "", status: "unknown", evidence: "", asks: [], via: "link", title: "QA Analyst" };
    });
    await useApp.getState().saveCurrentVersion();
    expect(useApp.getState().applications[0].role).toBe("QA Analyst");
  });

  it("la copia sigue ahí aunque se borre la versión guardada", async () => {
    await setup();
    const versionId = (await useApp.getState().saveCurrentVersion())!;
    await useApp.getState().deleteVersion(versionId);
    expect(useApp.getState().applications[0].cvCopy).not.toBeNull();
  });

  it("guardar dos veces el mismo aviso no duplica la postulación", async () => {
    await setup();
    await useApp.getState().saveCurrentVersion();
    await useApp.getState().saveCurrentVersion();
    expect(useApp.getState().applications).toHaveLength(1);
  });

  it("el respaldo lleva las postulaciones con su copia y las devuelve", async () => {
    await setup();
    await useApp.getState().saveCurrentVersion();
    const backup = await createBackup();
    expect(backup.applications?.[0].cvCopy).not.toBeNull();
    await useApp.getState().wipeEverything();
    expect(useApp.getState().applications).toHaveLength(0);
    expect((await importBackup(JSON.stringify(backup))).ok).toBe(true);
    await useApp.getState().init();
    expect(useApp.getState().applications[0].cvCopy?.headline).toBe(backup.applications![0].cvCopy!.headline);
  });
});
