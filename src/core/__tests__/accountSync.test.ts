/** The copy in the person's private space: it must never cost them data. */
import { describe, expect, it } from "vitest";
import { createAccountSync, type DocRef, type DocSnap } from "../storage/accountSync";

/** The host's database, in memory, with live listeners like the real one. */
function fakeHost(uid = "u1", canWrite = true) {
  const docs = new Map<string, Record<string, unknown>>();
  const listeners = new Map<string, Set<(s: DocSnap) => void>>();
  const writes: string[] = [];
  const snap = (path: string): DocSnap => ({ exists: docs.has(path), data: () => docs.get(path) ?? {}, metadata: { fromCache: false } });
  const emit = (path: string) => listeners.get(path)?.forEach((cb) => cb(snap(path)));
  const doc = (path: string): DocRef => ({
    get: async () => snap(path),
    set: async (v) => { writes.push(path); docs.set(path, structuredClone(v)); emit(path); },
    delete: async () => { docs.delete(path); emit(path); },
    onSnapshot: (next) => {
      const set = listeners.get(path) ?? new Set();
      listeners.set(path, set); set.add(next);
      queueMicrotask(() => next(snap(path)));
      return () => set.delete(next);
    },
    collection: (name) => ({ doc: (id) => doc(`${path}/${name}/${id}`) }),
  });
  const host = { use: async (name: string) => name === "db" ? { doc } : name === "user" ? { id: async () => uid, can: async () => canWrite } : null };
  return { host, docs, writes };
}

/** One device: its own local data and its own memory of what it synced. */
function device(host: ReturnType<typeof fakeHost>["host"], initial: object | null) {
  let json = initial ? JSON.stringify(initial) : JSON.stringify({ profiles: [], versions: [], base: { experiences: [], education: [] } });
  let listener = () => {};
  const mem = new Map<string, string>();
  const notices: string[] = [];
  const sync = createAccountSync({
    host,
    snapshot: async () => json,
    importJson: async (j) => { json = j; },
    reload: async () => {},
    notify: (t) => notices.push(t),
    onLocalChange: (l) => { listener = l; },
    storage: { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => { mem.set(k, v); }, removeItem: (k) => { mem.delete(k); } },
    delayMs: 0,
  });
  return {
    sync, notices, local: () => JSON.parse(json),
    change(next: object) { json = JSON.stringify(next); listener(); },
  };
}
const cv = (marker: string, filler = 0) => ({
  exportedAt: 1, profiles: [{ id: "p1" }], versions: [], base: { experiences: [{ role: marker }], education: [] }, pad: "x".repeat(filler),
});
const tick = () => new Promise((r) => setTimeout(r, 20));

describe("guardar en la cuenta", () => {
  it("sube una copia y la parte en trozos si es grande", async () => {
    const h = fakeHost();
    const a = device(h.host, cv("QA", 190_000));
    await a.sync.start();
    const keys = [...h.docs.keys()].filter((k) => k.includes("/copia/"));
    expect(keys.filter((k) => /\/p\d+$/.test(k)).length).toBeGreaterThanOrEqual(3);
    expect(keys.some((k) => k.endsWith("/manifest"))).toBe(true);
    expect(a.sync.status().kind).toBe("cuenta");
  });

  it("un dispositivo vacío recibe la copia en vez de pisarla", async () => {
    const h = fakeHost();
    await device(h.host, cv("QA")).sync.start();
    const b = device(h.host, null);
    await b.sync.start();
    expect(b.local().base.experiences[0].role).toBe("QA");
    const man = h.docs.get("data/users/u1/cvflow/copia/manifest")!;
    expect(man.n).toBe(1);
  });

  it("sin nada en ningún lado, no escribe nada", async () => {
    const h = fakeHost();
    await device(h.host, null).sync.start();
    expect(h.writes).toEqual([]);
  });

  it("si los dos lados cambiaron, gana este dispositivo y lo otro queda como versión anterior", async () => {
    const h = fakeHost();
    const a = device(h.host, cv("de A"));
    await a.sync.start();
    // Another device writes a different copy while A has unsynced changes.
    const b = device(h.host, cv("de B"));
    a.change(cv("cambio de A"));
    await b.sync.start();          // B sees A's copy and has changes of its own: B wins
    await b.sync.flush();
    const prev = h.docs.get("data/users/u1/cvflow/respaldo-previo/manifest");
    expect(prev).toBeTruthy();
    expect(b.notices.join(" ")).toMatch(/otra versión/);
  });

  it("guarda los cambios locales después de un momento", async () => {
    const h = fakeHost();
    const a = device(h.host, cv("QA"));
    await a.sync.start();
    a.sync.attach();
    a.change(cv("QA", 10));
    await tick();
    const part = h.docs.get("data/users/u1/cvflow/copia/p0")!;
    expect(String(part.s)).toContain('"pad":"xxxxxxxxxx"');
  });
});

describe("quien no puede escribir", () => {
  it("trabaja en su navegador, avisa por qué y no toca la cuenta", async () => {
    const h = fakeHost("u2", false);
    const a = device(h.host, cv("QA"));
    await a.sync.start();
    expect(a.sync.status().kind).toBe("local");
    expect(a.sync.status().note).toMatch(/Colaborador/);
    expect(h.writes).toEqual([]);
  });
});

describe("volver atrás y borrar", () => {
  it("volver a la versión anterior intercambia lugares sin perder ninguna", async () => {
    const h = fakeHost();
    await device(h.host, cv("uno")).sync.start();          // the account holds "uno"
    const b = device(h.host, cv("dos"));                    // another device with its own data
    await b.sync.start();                                   // "dos" wins; "uno" goes to the previous copy
    expect(b.local().base.experiences[0].role).toBe("dos");
    await b.sync.restorePrevious();
    expect(b.local().base.experiences[0].role).toBe("uno");
    // "dos" is now the previous copy, so going back again is possible.
    const prev = h.docs.get("data/users/u1/cvflow/respaldo-previo/p0")!;
    expect(String(prev.s)).toContain('"role":"dos"');
    const live = h.docs.get("data/users/u1/cvflow/copia/p0")!;
    expect(String(live.s)).toContain('"role":"uno"');
  });

  it("borrar todo quita la copia, la anterior y los datos de este navegador", async () => {
    const h = fakeHost();
    const a = device(h.host, cv("QA"));
    await a.sync.start();
    let wiped = false;
    await a.sync.wipeAll(async () => { wiped = true; });
    expect(wiped).toBe(true);
    expect([...h.docs.keys()].filter((k) => k.includes("/copia/") || k.includes("/respaldo-previo/"))).toEqual([]);
  });

  it("si borrar lo local falla, lo dice en vez de callarlo", async () => {
    const h = fakeHost();
    const a = device(h.host, cv("QA"));
    await a.sync.start();
    await expect(a.sync.wipeAll(async () => { throw new Error("no pude"); })).rejects.toThrow("no pude");
  });
});
