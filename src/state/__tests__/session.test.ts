/**
 * Lives under src/state — not src/core — because it exercises the store.
 * Core tests must never reach into the state layer; that would invert the
 * ui → state → core dependency rule the architecture depends on.
 */
import { describe, expect, it } from "vitest";
import { isSessionWorthKeeping, persistableSession, type SessionState } from "../store";
import {
  ChangeProposalSchema, CompanionDocsSchema, JobAnalysisSchema,
  JobPostingSchema, TailorSessionSchema,
} from "../../core/domain/model";
import { buildDemoBase, buildDemoProfiles } from "../../core/demo/demoData";
import { buildResume } from "../../core/tailor/buildResume";

const session = (patch: Partial<SessionState> = {}): SessionState => ({
  step: "input",
  job: JobPostingSchema.parse({ id: "j", rawText: "", createdAt: 0 }),
  analysis: null, proposals: [], discarded: [],
  baseSnapshot: null, finalSnapshot: null, companion: null,
  versionId: "", contact: "", profileId: "", updatedAt: 0, busy: false, error: "",
  ...patch,
});

describe("persistencia de la sesión", () => {
  it("no guarda campos transitorios (busy/error) en disco", () => {
    const persisted = persistableSession(session({ busy: true, error: "fallo de red" }));
    expect(persisted).not.toHaveProperty("busy");
    expect(persisted).not.toHaveProperty("error");
    expect(persisted.step).toBe("input");
  });

  it("una sesión vacía no merece guardarse", () => {
    expect(isSessionWorthKeeping(session())).toBe(false);
  });

  it("una sesión con texto de oferta sí merece guardarse", () => {
    const s = session();
    s.job.rawText = "Buscamos QA con SQL";
    expect(isSessionWorthKeeping(s)).toBe(true);
  });

  it("un CV ya generado merece guardarse aunque no haya texto de oferta (modo manual)", () => {
    const base = buildDemoBase();
    const snapshot = buildResume(base, buildDemoProfiles()[0]);
    expect(isSessionWorthKeeping(session({ finalSnapshot: snapshot }))).toBe(true);
  });
});

describe("modo manual (sin IA)", () => {
  it("resuelve un CV completo solo con base + reglas del perfil", () => {
    const base = buildDemoBase();
    const profile = buildDemoProfiles()[0];
    const snapshot = buildResume(base, profile);

    expect(snapshot.fullName).toBe(base.personal.fullName);
    expect(snapshot.sections.length).toBeGreaterThan(0);
    const experience = snapshot.sections.find((s) => s.sectionId === "experience");
    expect(experience?.items.length).toBeGreaterThan(0);
    // No AI involved: nothing here can be fabricated.
    expect(snapshot.atsKeywords).toEqual([]);
  });
});

describe("round-trip de la sesión persistida", () => {
  /**
   * The real hazard of persistence is silent data loss: if the schema is
   * missing a field, reloading drops the user's work without any error.
   * This walks a fully-populated session through save → parse and asserts
   * nothing disappears.
   */
  it("no pierde ningún dato al guardarse y volver a leerse", () => {
    const base = buildDemoBase();
    const profile = buildDemoProfiles()[0];
    const snapshot = buildResume(base, profile);

    const full = session({
      step: "review",
      profileId: profile.id,
      analysis: JobAnalysisSchema.parse({
        roleTitle: "QA Engineer",
        matched: ["SQL"],
        missing: ["Kubernetes"],
        atsKeywords: ["QA", "SQL"],
        questions: ["¿Cuántos años con SQL?"],
      }),
      baseSnapshot: snapshot,
      finalSnapshot: snapshot,
      proposals: [ChangeProposalSchema.parse({
        id: "p1", kind: "rewrite-summary", section: "summary",
        description: "Ajusté el resumen", after: "Texto nuevo", status: "accepted",
      })],
      discarded: [{ description: "Algo inventado", why: "No está en tu base." }],
      companion: CompanionDocsSchema.parse({
        email: { subject: "Postulación", body: "Hola" },
        coverLetter: "Carta", linkedinMessage: "Mensaje",
      }),
    });
    full.job.rawText = "Buscamos QA con SQL";
    full.job.company = "Nubetech";

    const restored = TailorSessionSchema.parse(persistableSession(full));

    expect(restored.step).toBe("review");
    expect(restored.profileId).toBe(profile.id);
    expect(restored.job.rawText).toBe("Buscamos QA con SQL");
    expect(restored.job.company).toBe("Nubetech");
    expect(restored.analysis?.roleTitle).toBe("QA Engineer");
    expect(restored.analysis?.questions).toHaveLength(1);
    expect(restored.proposals).toHaveLength(1);
    expect(restored.proposals[0].status).toBe("accepted");
    expect(restored.discarded).toHaveLength(1);
    expect(restored.companion?.coverLetter).toBe("Carta");
    expect(restored.finalSnapshot?.sections.length).toBe(snapshot.sections.length);
    expect(restored.baseSnapshot?.fullName).toBe(snapshot.fullName);
  });
});
