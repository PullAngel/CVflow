/**
 * A copy of the person's data in their private space of the artifact's
 * database (`data/users/<id>/cvflow`), which nobody else reads, not even the
 * owner. It holds the same backup the file export makes (never API keys),
 * split in parts because a document takes at most 256 KiB.
 *
 * Rules that keep it from ever costing someone their data:
 *  - nothing is uploaded before a confirmed read (not from cache) of what is stored;
 *  - before replacing a copy this device had not seen, that copy is kept in "respaldo-previo";
 *  - an empty device never overwrites a copy, it receives it;
 *  - only the "Borrar todos mis datos" button deletes anything, after a confirmation.
 */
const PART = 80_000;           // characters per part; with accents still far under 256 KiB
const WAIT_MS = 5_000;
const LS = "cvflow-sync";
const SHARED_NOTE = "Con el acceso que tienes a este CVFlow, tus datos se guardan en este navegador. Para guardarlos también en tu cuenta de Claude, pide a quien te lo compartió acceso de Colaborador.";
const LOCAL_NOTE = "Tus datos quedan en este navegador. Abre CVFlow desde Claude con tu cuenta para guardarlos también en tu espacio privado.";

/* The slice of the host's database this uses. */
export interface DocSnap { exists: boolean; data(): Record<string, unknown>; metadata?: { fromCache?: boolean } }
export interface DocRef {
  get(): Promise<DocSnap>;
  set(value: Record<string, unknown>): Promise<unknown>;
  delete(): Promise<unknown>;
  onSnapshot(next: (s: DocSnap) => void, error: (e: unknown) => void): () => void;
  collection(name: string): ColRef;
}
export interface ColRef { doc(id: string): DocRef }
export interface HostDb { doc(path: string): DocRef }
export interface HostUser { id(): Promise<string>; can?(permission: string): Promise<boolean> }
export interface HostRuntime { use(name: string): Promise<unknown> }

interface Manifest { gen: string; n: number; hash: string; len: number; at: number; v: number }
export interface SyncStatus { kind: "cargando" | "cuenta" | "local"; lastAt: number; prevAt: number; note: string; error: string; persisted: boolean | null }

export interface SyncOptions {
  host: HostRuntime | undefined;
  /** The whole state as backup JSON. */
  snapshot(): Promise<string>;
  /** Replace the local data with this backup. */
  importJson(json: string): Promise<void>;
  /** Re-read the app's state after an import. */
  reload(): Promise<void>;
  notify(text: string): void;
  /** Called after every change of local data. */
  onLocalChange(listener: () => void): void;
  /** The older single-key copy, read once to migrate it. */
  legacy?: { get(key: string, shared?: boolean): Promise<{ value: string } | null | undefined>; set(key: string, value: string, shared?: boolean): Promise<unknown> };
  storage?: Pick<Storage, "getItem" | "setItem" | "removeItem">;
  delayMs?: number;
}

export function hashOf(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
  return `${h.toString(36)}-${s.length.toString(36)}`;
}
/** The same data exported twice differs only by its timestamp. */
export function canonical(json: string): string {
  try { const o = JSON.parse(json); delete o.exportedAt; return JSON.stringify(o); } catch { return json; }
}
export function isEmptySnapshot(json: string): boolean {
  try {
    const o = JSON.parse(json);
    return !o.profiles?.length && !o.versions?.length && !o.base?.experiences?.length && !o.base?.education?.length
      && !o.kit?.answers?.length && !o.applications?.length;
  } catch { return true; }
}

export function createAccountSync(opts: SyncOptions) {
  const ls = opts.storage ?? (typeof localStorage !== "undefined" ? localStorage : undefined);
  let copia: ColRef | null = null;
  let previo: ColRef | null = null;
  let ready = false;
  let remote: Manifest | null = null;
  let pushing: string | null = null;
  let busy: Promise<unknown> = Promise.resolve();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let memLast: { hash?: string; at?: number } | null = null;
  const subs = new Set<() => void>();
  let state: SyncStatus = { kind: "cargando", lastAt: 0, prevAt: 0, note: "", error: "", persisted: null };
  const set = (p: Partial<SyncStatus>) => { state = { ...state, ...p }; subs.forEach((f) => f()); };

  const readLast = (): { hash?: string; at?: number } => {
    if (memLast) return memLast;
    try { return (memLast = JSON.parse(ls?.getItem(LS) ?? "{}") ?? {}); } catch { return (memLast = {}); }
  };
  const writeLast = (v: { hash?: string; at?: number }) => { memLast = v; try { ls?.setItem(LS, JSON.stringify(v)); } catch { /* kept in memory */ } };
  const lastHash = () => readLast().hash ?? "";
  const markSynced = (hash: string, at: number) => { writeLast({ hash, at }); set({ lastAt: at }); };
  const queue = <T,>(f: () => Promise<T>) => { const run = busy.then(f); busy = run.catch(() => undefined); return run; };
  const localJson = async () => canonical(await opts.snapshot());

  async function readParts(col: ColRef, man: Manifest | null): Promise<string | null> {
    if (!man) return null;
    for (let attempt = 0; attempt < 2; attempt++) {
      const parts: string[] = [];
      let ok = true;
      for (let i = 0; i < man.n; i++) {
        const snap = await col.doc(`p${i}`).get();
        const d = snap.exists ? snap.data() : null;
        if (!d || d.gen !== man.gen) { ok = false; break; }
        parts.push(String(d.s));
      }
      if (ok) { const json = parts.join(""); if (hashOf(json) === man.hash) return json; }
      await new Promise((r) => setTimeout(r, opts.delayMs === 0 ? 0 : 1500));
      const m = await col.doc("manifest").get();
      if (!m.exists) return null;
      man = m.data() as unknown as Manifest;
    }
    return null;
  }

  async function writeParts(col: ColRef, json: string, previousN = 0): Promise<Manifest> {
    const gen = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    const n = Math.max(1, Math.ceil(json.length / PART));
    for (let i = 0; i < n; i++) await col.doc(`p${i}`).set({ gen, i, s: json.slice(i * PART, (i + 1) * PART) });
    const man: Manifest = { gen, n, hash: hashOf(json), len: json.length, at: Date.now(), v: 1 };
    await col.doc("manifest").set(man as unknown as Record<string, unknown>);
    for (let i = n; i < previousN; i++) { try { await col.doc(`p${i}`).delete(); } catch { /* leftovers are harmless */ } }
    return man;
  }

  async function backupRemote(): Promise<boolean> {
    if (!copia || !previo) return false;
    const json = await readParts(copia, remote);
    if (!json) return false;
    let previousN = 0;
    try { const m = await previo.doc("manifest").get(); if (m.exists) previousN = (m.data() as unknown as Manifest).n || 0; } catch { /* first time */ }
    const man = await writeParts(previo, json, previousN);
    set({ prevAt: man.at });
    return true;
  }

  async function importRemote(json: string) {
    const o = JSON.parse(json);
    if (!o.exportedAt) o.exportedAt = Date.now();
    await opts.importJson(JSON.stringify(o));
    await opts.reload();
  }

  async function push(force = false) {
    if (!ready || !copia) return;
    const json = await localJson();
    const h = hashOf(json);
    if (h === lastHash() && remote && remote.hash === h) return;
    if (remote && remote.hash === h) { markSynced(h, remote.at); return; }
    if (!remote && isEmptySnapshot(json)) return;
    if (remote && remote.hash !== lastHash()) {
      if (await backupRemote()) opts.notify("Había otra versión de tus datos en tu cuenta. La guardé en Ajustes > Tus datos > Versión anterior antes de reemplazarla con la de este dispositivo.");
    } else if (remote && isEmptySnapshot(json) && !force) {
      // An empty device must not wipe a copy: keep it where it can be recovered.
      await backupRemote();
    }
    pushing = h;
    try {
      remote = await writeParts(copia, json, remote?.n);
      markSynced(h, remote.at);
      set({ kind: "cuenta", error: "" });
    } catch (e) {
      const code = (e as { code?: string })?.code;
      if (code === "invalid_argument" && !remote) { ready = false; copia = null; previo = null; set({ kind: "local", note: SHARED_NOTE, error: "" }); return; }
      set({ error: code === "quota_exceeded" ? "Tu espacio en Claude está lleno. Exporta un respaldo y borra versiones viejas." : "No pude guardar en tu cuenta. Lo intento de nuevo con el próximo cambio." });
    } finally { pushing = null; }
  }

  async function reconcile(man: Manifest | null) {
    remote = man;
    const first = !ready;
    ready = true;
    set({ kind: "cuenta" });
    const json = await localJson();
    const h = hashOf(json);
    const last = lastHash();
    if (!man) {
      if (first && isEmptySnapshot(json) && opts.legacy) {
        try { const c = await opts.legacy.get("cvflow-copia", false); if (c?.value) await importRemote(c.value); } catch { /* no legacy copy */ }
      }
      await push();
      return;
    }
    if (man.hash === h) { markSynced(h, man.at); return; }
    if (man.hash === last) { await push(); return; }       // only this device changed
    if (pushing && man.hash === pushing) return;
    if (isEmptySnapshot(json) || h === last) {
      const remoteJson = await readParts(copia!, man);
      if (!remoteJson) { set({ error: "No pude leer tu copia en la cuenta. Recarga más tarde." }); return; }
      await importRemote(remoteJson);
      markSynced(man.hash, man.at);
      if (!first || !isEmptySnapshot(json)) opts.notify("Traje la versión más nueva de tus datos desde tu cuenta de Claude.");
      return;
    }
    // Both sides changed: this device wins and the other copy goes to "Versión anterior".
    await push();
  }

  return {
    status: () => state,
    subscribe(f: () => void) { subs.add(f); return () => { subs.delete(f); }; },

    async start() {
      try {
        if (typeof navigator !== "undefined" && navigator.storage?.persist) {
          const p = await navigator.storage.persist();
          set({ persisted: Boolean((await navigator.storage.persisted?.()) ?? p) });
        }
      } catch { /* an old browser */ }
      let db: HostDb | null = null;
      let uid: string | null = null;
      let noWrite = false;
      try {
        const [d, u] = await Promise.all([opts.host?.use("db"), opts.host?.use("user")]) as [HostDb | null, HostUser | null];
        db = d ?? null;
        uid = u ? await u.id() : null;
        if (u && uid) {
          let w: boolean | null = null;
          try { w = (await u.can?.("data.write")) ?? null; } catch { /* unknown: assume yes */ }
          if (w === false) { uid = null; noWrite = true; }
        }
      } catch { /* no account */ }
      if (!db || !uid) {
        set({ kind: "local", note: noWrite ? SHARED_NOTE : LOCAL_NOTE });
        // No account: keep writing the older single-key copy, and migrate it into an empty browser.
        if (opts.legacy) {
          try {
            const json = await opts.snapshot();
            if (isEmptySnapshot(json)) { const c = await opts.legacy.get("cvflow-copia", false); if (c?.value) { await opts.importJson(c.value); await opts.reload(); } }
          } catch { /* nothing to migrate */ }
        }
        return;
      }
      const root = db.doc(`data/users/${uid}/cvflow`);
      copia = root.collection("copia");
      previo = root.collection("respaldo-previo");
      previo.doc("manifest").get().then((s) => { if (s.exists) set({ prevAt: Number((s.data() as unknown as Manifest).at) || 0 }); }).catch(() => undefined);
      let firstDone!: () => void;
      const firstP = new Promise<void>((r) => { firstDone = r; });
      const waiting = setTimeout(() => {
        if (!ready) set({ note: "Tu cuenta está tardando en responder. Sigo con lo de este navegador y guardo cuando conteste." });
        firstDone();
      }, opts.delayMs === 0 ? 50 : WAIT_MS);
      copia.doc("manifest").onSnapshot((snap) => {
        if (snap.metadata?.fromCache) return;
        const man = snap.exists ? (snap.data() as unknown as Manifest) : null;
        if (ready && man && remote && man.gen === remote.gen) return;
        if (ready && man && pushing && man.hash === pushing) return;
        void queue(async () => { await reconcile(man); clearTimeout(waiting); set({ note: "" }); firstDone(); });
      }, () => {
        clearTimeout(waiting);
        set({ note: "Se cortó la conexión con tu cuenta. Tus cambios quedan en este navegador; recarga para volver a guardarlos.", kind: "local" });
        firstDone();
      });
      await firstP;
    },

    /** Start watching local changes. Call after `start`. */
    attach() {
      opts.onLocalChange(() => {
        clearTimeout(timer);
        timer = setTimeout(() => {
          if (state.kind === "cuenta") void queue(() => push());
          else if (state.kind === "local" && opts.legacy) {
            void opts.snapshot().then((json) => opts.legacy!.set("cvflow-copia", json, false)).catch(() => undefined);
          }
        }, opts.delayMs ?? 2000);
      });
    },

    flush() { clearTimeout(timer); return queue(() => push()); },

    /** Swap places: what is there now becomes "Versión anterior" and the previous one returns. */
    restorePrevious() {
      return queue(async () => {
        if (!previo) throw new Error("No hay cuenta conectada.");
        const m = await previo.doc("manifest").get();
        if (!m.exists) throw new Error("No hay una versión anterior guardada.");
        const man = m.data() as unknown as Manifest;
        const old = await readParts(previo, man);
        if (!old) throw new Error("No pude leer la versión anterior.");
        const current = await localJson();
        const written = await writeParts(previo, current, man.n);
        set({ prevAt: written.at });
        await importRemote(old);
        await push(true);
      });
    },

    /** Only from the button that asks first. Inside the queue so no pending copy re-uploads while deleting. */
    async wipeAll(wipeLocal: () => Promise<void>) {
      clearTimeout(timer);
      let failure: unknown = null;
      await queue(async () => {
        try {
          for (const col of [copia, previo]) {
            if (!col) continue;
            let n = 0;
            try { const m = await col.doc("manifest").get(); if (m.exists) n = (m.data() as unknown as Manifest).n || 0; } catch { /* nothing stored */ }
            try { await col.doc("manifest").delete(); } catch { /* already gone */ }
            for (let i = 0; i < Math.max(n, 1); i++) { try { await col.doc(`p${i}`).delete(); } catch { /* already gone */ } }
          }
          remote = null;
          memLast = {};
          try { ls?.removeItem(LS); } catch { /* ignore */ }
          if (opts.legacy) { try { await opts.legacy.set("cvflow-copia", "", false); } catch { /* ignore */ } }
          set({ lastAt: 0, prevAt: 0 });
          await wipeLocal();
        } catch (e) { failure = e; }
      });
      clearTimeout(timer);
      if (failure) throw failure;
    },
  };
}
export type AccountSync = ReturnType<typeof createAccountSync>;
