/** The answer bank: screening questions answered once, copied many times. */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ProfessionalBaseSchema } from "../domain/model";

const kv = vi.hoisted(() => ({ kit: undefined as unknown }));
vi.mock("../storage/db", async () => {
  const { ProfessionalBaseSchema: B, SettingsSchema, ApplicationKitSchema } = await import("../domain/model");
  const table = { clear: async () => {}, bulkPut: async () => {}, toArray: async () => [] };
  return {
    db: { kv: {}, profiles: table, versions: table, transaction: async (...args: unknown[]) => (args.at(-1) as () => Promise<void>)() },
    loadBase: async () => B.parse({}),
    saveBase: async () => {},
    loadSettings: async () => SettingsSchema.parse({}),
    saveSettings: async () => {},
    loadKit: async () => ApplicationKitSchema.parse(kv.kit ?? {}),
    saveKit: async (kit: unknown) => { kv.kit = kit; },
    loadApplications: async () => [],
    saveApplications: async () => {},
    loadRestorePoints: async () => [],
    saveRestorePoints: async () => {},
  };
});

import { answerFor, defaultKit, editAnswer, recallAnswers, rememberAnswers, suggestedAnswers } from "../kit/answers";
import { createBackup, importBackup } from "../storage/backup";

beforeEach(() => { kv.kit = undefined; });

const answer = () => defaultKit().answers[0];

describe("banco de respuestas", () => {
  it("trae las preguntas típicas de un aviso, sin contestar", () => {
    const { answers } = defaultKit();
    const questions = answers.map((a) => a.question).join(" | ");
    for (const piece of ["ARS", "USD", "Modalidad", "monotributo", "inglés", "Zona", "empezar", "interesa"]) {
      expect(questions).toContain(piece);
    }
    expect(answers.every((a) => !a.short && !a.long)).toBe(true);
  });

  it("la variante de un perfil gana, y lo que no cambia se hereda", () => {
    let a = editAnswer(answer(), "", { short: "general", long: "general larga" });
    a = editAnswer(a, "seg", { short: "para seguridad" });
    expect(answerFor(a, "seg")).toEqual({ short: "para seguridad", long: "general larga" });
    expect(answerFor(a, "qa")).toEqual({ short: "general", long: "general larga" });
  });

  it("borrar una variante devuelve la respuesta general", () => {
    let a = editAnswer(answer(), "", { short: "general" });
    a = editAnswer(editAnswer(a, "seg", { short: "x" }), "seg", { short: "" });
    expect(answerFor(a, "seg").short).toBe("general");
  });

  it("propone respuestas con lo que ya está en la experiencia, sin contar dos veces", () => {
    const base = ProfessionalBaseSchema.parse({
      personal: { location: "Buenos Aires" },
      availability: "Inmediata",
      languages: [{ id: "l", name: "Inglés", level: "advanced", cefr: "B2" }],
      salary: { amount: "900000", currency: "ARS" },
      experiences: [
        { id: "a", role: "QA", company: "A", startDate: "2020-01", endDate: "2022-01" },
        { id: "b", role: "QA", company: "B", startDate: "2021-01", endDate: "2023-01" },
      ],
    });
    expect(suggestedAnswers(base, new Date(2026, 0, 1))).toEqual({
      zone: "Buenos Aires", start: "Inmediata", english: "B2",
      "salary-ars": "900000 ARS", years: "3 años",
    });
  });

  it("viaja en el respaldo y vuelve", async () => {
    kv.kit = { answers: [editAnswer(answer(), "", { short: "guardada" })] };
    const json = JSON.stringify(await createBackup());
    kv.kit = undefined;
    expect(await importBackup(json)).toEqual({ ok: true });
    expect(JSON.stringify(kv.kit)).toContain("guardada");
  });

  it("un respaldo sin banco no borra el que ya hay", async () => {
    kv.kit = { answers: [editAnswer(answer(), "", { short: "la mía" })] };
    const { kit: _none, ...old } = await createBackup();
    await importBackup(JSON.stringify(old));
    expect(JSON.stringify(kv.kit)).toContain("la mía");
  });
});

describe("respuestas a las preguntas de la IA", () => {
  const Q = "¿Tienes experiencia con Docker?";

  it("lo guardado vuelve cuando la IA repite la pregunta, aunque cambie la puntuación", () => {
    const kit = rememberAnswers(defaultKit(), [{ question: Q, answer: "Sí, en un proyecto propio" }], "qa");
    expect(recallAnswers(kit, ["tienes experiencia con docker"], "qa")).toEqual(["Sí, en un proyecto propio"]);
  });

  it("guardar de nuevo actualiza en vez de duplicar, y lo vacío no se guarda", () => {
    let kit = rememberAnswers(defaultKit(), [{ question: Q, answer: "antes" }], "");
    kit = rememberAnswers(kit, [{ question: Q, answer: "ahora" }, { question: "Otra", answer: "  " }], "");
    expect(kit.answers).toHaveLength(defaultKit().answers.length + 1);
    expect(recallAnswers(kit, [Q, "Otra"], "")).toEqual(["ahora", ""]);
  });

  it("una respuesta larga va a la versión larga", () => {
    const long = "x".repeat(200);
    const saved = rememberAnswers(defaultKit(), [{ question: Q, answer: long }], "").answers.at(-1)!;
    expect(saved).toMatchObject({ short: "", long });
  });

  it("si el perfil tiene variante, se actualiza la variante y no la general", () => {
    let kit = rememberAnswers(defaultKit(), [{ question: Q, answer: "general" }], "");
    const id = kit.answers.at(-1)!.id;
    kit = { ...kit, answers: kit.answers.map((a) => (a.id === id ? editAnswer(a, "seg", { short: "vieja" }) : a)) };
    kit = rememberAnswers(kit, [{ question: Q, answer: "nueva" }], "seg");
    expect(recallAnswers(kit, [Q], "seg")).toEqual(["nueva"]);
    expect(recallAnswers(kit, [Q], "qa")).toEqual(["general"]);
  });

  it("lo que se cargó a mano en el banco nunca se rellena hacia la IA", () => {
    const manual = { ...defaultKit(), answers: defaultKit().answers.map((a) => ({ ...a, short: "900000" })) };
    expect(recallAnswers(manual, [manual.answers[0].question], "")).toEqual([""]);
  });
});
