/** The welcome screen is for the first time only, and a browser that forgets must not break it. */
import { describe, expect, it } from "vitest";
import { GREETING_LINES, markGreeted, shouldGreet } from "../greeting";

const memory = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); } };
};

describe("pantalla de saludo", () => {
  it("se muestra la primera vez y no vuelve después", () => {
    const s = memory();
    expect(shouldGreet(s)).toBe(true);
    markGreeted(s);
    expect(shouldGreet(s)).toBe(false);
  });
  it("quien ya tiene datos de antes no la ve: no es su primera vez", () => {
    expect(shouldGreet(memory(), true)).toBe(false);
  });
  it("si el navegador no deja guardar, se muestra sin romper nada", () => {
    const broken = { getItem: () => { throw new Error("bloqueado"); }, setItem: () => { throw new Error("bloqueado"); } };
    expect(shouldGreet(broken)).toBe(true);
    expect(() => markGreeted(broken)).not.toThrow();
  });
  it("dice las cuatro cosas que hace CVFlow", () => {
    expect(GREETING_LINES).toEqual([
      "Crea tu perfil completo.",
      "Adapta tu CV a cada postulación.",
      "Busca más ofertas en base a tu perfil.",
      "Lleva un control de tus postulaciones.",
    ]);
  });
});
