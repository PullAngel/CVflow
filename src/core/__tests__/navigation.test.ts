/** The back arrow: one step back inside Adaptar, else the screen you came from, else nothing. */
import { describe, expect, it } from "vitest";
import { backTarget, pushTrail } from "../navigation";

const at = (patch: Partial<Parameters<typeof backTarget>[0]> = {}) =>
  backTarget({ tab: "tailor", trail: [], step: "input", hasProposals: false, ...patch });

describe("volver atrás", () => {
  it("en la pantalla de inicio y sin historial no hay a dónde volver", () => {
    expect(at()).toBeNull();
  });

  it("vuelve a la pantalla de la que vino", () => {
    expect(at({ trail: ["base", "search"] })).toEqual({ kind: "tab", tab: "search", trail: ["base"] });
  });

  it("dentro de una postulación retrocede un paso, aunque haya historial", () => {
    expect(at({ step: "export", trail: ["search"] })).toEqual({ kind: "step", step: "edit" });
    expect(at({ step: "edit", hasProposals: true })).toEqual({ kind: "step", step: "review" });
    expect(at({ step: "edit", hasProposals: false })).toEqual({ kind: "step", step: "input" });
    for (const step of ["review", "questions", "analyzing"] as const) {
      expect(at({ step })).toEqual({ kind: "step", step: "input" });
    }
  });

  it("fuera de Adaptar el paso de la postulación no cuenta", () => {
    expect(at({ tab: "base", step: "export", trail: [] })).toBeNull();
    expect(at({ tab: "base", step: "export", trail: ["tailor"] })).toEqual({ kind: "tab", tab: "tailor", trail: [] });
  });
});

describe("el rastro de pantallas", () => {
  it("anota la pantalla que se deja, sin repetir y con tope", () => {
    expect(pushTrail([], "tailor")).toEqual(["tailor"]);
    expect(pushTrail(["tailor"], "tailor")).toEqual(["tailor"]);
    const long = Array.from({ length: 30 }, (_, i) => (i % 2 ? "base" : "search")) as ("base" | "search")[];
    expect(pushTrail(long, "tailor").length).toBeLessThanOrEqual(20);
  });
});

import { GROUPS, groupOf, groupTarget, subTabs } from "../navigation";

describe("cuatro pestañas con subpestañas", () => {
  it("cada pantalla pertenece a una sola pestaña y ninguna se pierde", () => {
    const all = GROUPS.flatMap((g) => g.tabs.map((t) => t.tab)).sort();
    expect(all).toEqual(["base", "history", "profiles", "search", "settings", "tailor"]);
    expect(groupOf("profiles").id).toBe("perfil");
    expect(groupOf("search").id).toBe("adaptar");
  });
  it("al volver a una pestaña abre la última subpestaña que usaste", () => {
    const adaptar = GROUPS.find((g) => g.id === "adaptar")!;
    expect(groupTarget(adaptar, { adaptar: "search" }, true)).toBe("search");
    expect(groupTarget(adaptar, {}, true)).toBe("tailor");
  });
  it("sin motor que busque en la web, Buscar no aparece ni se recuerda", () => {
    const adaptar = GROUPS.find((g) => g.id === "adaptar")!;
    expect(subTabs(adaptar, false).map((t) => t.tab)).toEqual(["tailor"]);
    expect(groupTarget(adaptar, { adaptar: "search" }, false)).toBe("tailor");
  });
});
