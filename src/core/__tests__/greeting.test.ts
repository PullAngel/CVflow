/** The welcome screen: every time CVFlow opens, about four seconds, and it can always be closed. */
import { describe, expect, it } from "vitest";
import { GREETING_LINES, SPLASH_COLLAPSE_MS, SPLASH_MS } from "../greeting";

describe("pantalla de saludo", () => {
  it("dura 4 segundos y empieza a plegarse antes de terminar", () => {
    expect(SPLASH_MS).toBe(4000);
    expect(SPLASH_COLLAPSE_MS).toBeLessThan(SPLASH_MS);
    expect(SPLASH_MS - SPLASH_COLLAPSE_MS).toBeGreaterThanOrEqual(600); // room for the bounce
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
