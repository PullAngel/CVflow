/** Keep a copy in the host's own storage, for when the browser forgets. */
import { describe, expect, it } from "vitest";
import { createMirrorWriter, restoreFromMirror, MIRROR_KEY } from "../storage/mirror";

function fakeHost(initial?: string) {
  const data = new Map<string, string>(initial === undefined ? [] : [[MIRROR_KEY, initial]]);
  const calls: { key: string; shared?: boolean }[] = [];
  return {
    data, calls,
    host: {
      get: async (key: string) => (data.has(key) ? { key, value: data.get(key) as string } : null),
      set: async (key: string, value: string, shared?: boolean) => { calls.push({ key, shared }); data.set(key, value); return { key }; },
    },
  };
}

describe("recuperar la copia", () => {
  it("si el navegador está vacío y hay copia, la importa", async () => {
    const f = fakeHost('{"v":1}');
    const imported: string[] = [];
    const ok = await restoreFromMirror(f.host, { isEmpty: async () => true, importJson: async (j) => { imported.push(j); } });
    expect(ok).toBe(true);
    expect(imported).toEqual(['{"v":1}']);
  });

  it("si ya hay datos aquí, no los pisa", async () => {
    const f = fakeHost('{"v":1}');
    const imported: string[] = [];
    expect(await restoreFromMirror(f.host, { isEmpty: async () => false, importJson: async (j) => { imported.push(j); } })).toBe(false);
    expect(imported).toEqual([]);
  });

  it("sin copia o sin almacenamiento, sigue sin error", async () => {
    const opts = { isEmpty: async () => true, importJson: async () => {} };
    expect(await restoreFromMirror(fakeHost().host, opts)).toBe(false);
    expect(await restoreFromMirror(undefined, opts)).toBe(false);
  });
});

describe("guardar la copia", () => {
  it("junta varios cambios en un solo guardado, privado", async () => {
    const f = fakeHost();
    let n = 0;
    const w = createMirrorWriter(f.host, { snapshot: async () => `v${++n}`, onError: () => {}, delayMs: 5 });
    w.schedule(); w.schedule(); w.schedule();
    await w.flush();
    expect(f.calls).toEqual([{ key: MIRROR_KEY, shared: false }]);
  });

  it("no vuelve a guardar lo que no cambió", async () => {
    const f = fakeHost();
    const w = createMirrorWriter(f.host, { snapshot: async () => "igual", onError: () => {}, delayMs: 5 });
    w.schedule(); await w.flush();
    w.schedule(); await w.flush();
    expect(f.calls).toHaveLength(1);
  });

  it("si no entra o falla, avisa en vez de callar", async () => {
    const errors: string[] = [];
    const host = { get: async () => null, set: async () => { throw new Error("cuota"); } };
    const w = createMirrorWriter(host, { snapshot: async () => "x", onError: (m) => errors.push(m), delayMs: 5 });
    w.schedule(); await w.flush();
    expect(errors).toHaveLength(1);
    expect(errors[0]).toMatch(/respaldo/i);
  });
});
