import { describe, expect, it } from "vitest";
import {
  companionDocsResponseSchema, jobAnalysisResponseSchema, proposalsResponseSchema,
  type ResponseSchema,
} from "../ai/responseSchemas";
import {
  CompanionDocsSchema, JobAnalysisSchema, ChangeProposalSchema, TailorSessionSchema,
} from "../domain/model";

/**
 * Build a minimal value that satisfies a response schema: every required
 * property present, with a value of the declared type. Feeding this through
 * the matching Zod schema proves the two definitions still agree — which is
 * the whole reason the hand-written provider schemas are safe to keep.
 */
function fixture(schema: ResponseSchema): unknown {
  switch (schema.type) {
    case "STRING": return schema.enum ? schema.enum[0] : "texto";
    case "NUMBER": case "INTEGER": return 1;
    case "BOOLEAN": return true;
    case "ARRAY": return schema.items ? [fixture(schema.items)] : [];
    case "OBJECT": {
      const out: Record<string, unknown> = {};
      for (const key of schema.required ?? []) {
        const prop = schema.properties?.[key];
        if (!prop) throw new Error(`"${key}" está en required pero no en properties`);
        out[key] = fixture(prop);
      }
      return out;
    }
  }
}

describe("paridad entre los esquemas de respuesta y el dominio Zod", () => {
  it("una respuesta conforme al esquema de análisis es válida para JobAnalysisSchema", () => {
    expect(() => JobAnalysisSchema.parse(fixture(jobAnalysisResponseSchema))).not.toThrow();
  });

  it("una propuesta conforme al esquema es válida para ChangeProposalSchema", () => {
    const [item] = fixture(proposalsResponseSchema) as Record<string, unknown>[];
    // `id` and `status` are assigned locally, never by the model.
    expect(() => ChangeProposalSchema.parse({ ...item, id: "x", status: "pending" })).not.toThrow();
  });

  it("el esquema de propuestas NO le pide al modelo campos que asigna el código local", () => {
    const props = Object.keys(proposalsResponseSchema.items?.properties ?? {});
    expect(props).not.toContain("id");
    expect(props).not.toContain("status");
  });

  it("una respuesta conforme al esquema de documentos es válida para CompanionDocsSchema", () => {
    expect(() => CompanionDocsSchema.parse(fixture(companionDocsResponseSchema))).not.toThrow();
  });

  it("todo campo declarado required existe en properties", () => {
    const check = (s: ResponseSchema) => {
      for (const key of s.required ?? []) expect(s.properties?.[key]).toBeDefined();
      Object.values(s.properties ?? {}).forEach(check);
      if (s.items) check(s.items);
    };
    [jobAnalysisResponseSchema, proposalsResponseSchema, companionDocsResponseSchema].forEach(check);
  });

  it("los enums de kind y section coinciden con los del dominio", () => {
    const item = proposalsResponseSchema.items!;
    for (const kind of item.properties!.kind.enum!) {
      expect(() => ChangeProposalSchema.shape.kind.parse(kind)).not.toThrow();
    }
    for (const section of item.properties!.section.enum!) {
      expect(() => ChangeProposalSchema.shape.section.parse(section)).not.toThrow();
    }
  });
});

describe("TailorSessionSchema (sesión persistida)", () => {
  const validSession = {
    step: "review",
    job: { id: "j1", rawText: "oferta", createdAt: 1 },
    profileId: "p1",
  };

  it("acepta una sesión mínima y completa los valores por defecto", () => {
    const parsed = TailorSessionSchema.parse(validSession);
    expect(parsed.proposals).toEqual([]);
    expect(parsed.analysis).toBeNull();
    expect(parsed.finalSnapshot).toBeNull();
  });

  it("rechaza una sesión corrupta en vez de dejarla entrar a la app", () => {
    expect(() => TailorSessionSchema.parse({ step: "paso-inventado", job: validSession.job })).toThrow();
    expect(() => TailorSessionSchema.parse({ step: "input" })).toThrow(); // sin job
  });

  it("no persiste los campos transitorios busy/error", () => {
    const parsed = TailorSessionSchema.parse({ ...validSession, busy: true, error: "boom" });
    expect(parsed).not.toHaveProperty("busy");
    expect(parsed).not.toHaveProperty("error");
  });
});
