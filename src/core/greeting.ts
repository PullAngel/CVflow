/** The welcome screen: what it says, and when it is shown (only the very first time). */
export const GREETING_LINES = [
  "Crea tu perfil completo.",
  "Adapta tu CV a cada postulación.",
  "Busca más ofertas en base a tu perfil.",
  "Lleva un control de tus postulaciones.",
];

const KEY = "cvflow-saludo";
type Store = Pick<Storage, "getItem" | "setItem">;

/** `hasData`: someone who already has their CV here has seen CVFlow before, even if this browser forgot the flag. */
export function shouldGreet(storage: Store | undefined, hasData = false): boolean {
  if (hasData) return false;
  try { return storage?.getItem(KEY) !== "1"; } catch { return true; }
}

export function markGreeted(storage: Store | undefined): void {
  try { storage?.setItem(KEY, "1"); } catch { /* shown again next time, which is harmless */ }
}
