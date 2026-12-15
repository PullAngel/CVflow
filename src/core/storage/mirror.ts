/**
 * A second copy of the person's data in the host's own storage.
 *
 * Inside an artifact the browser may refuse IndexedDB or forget it between
 * visits. When the host offers `window.storage`, a private copy of the backup
 * (never shared, never with API keys: `createBackup` leaves them out) is kept
 * there and restored only into an empty browser, so it can never overwrite
 * what is already here.
 */
export const MIRROR_KEY = "cvflow-copia";

/** The slice of `window.storage` this uses. */
export interface KeyValueHost {
  get(key: string, shared?: boolean): Promise<{ key?: string; value: string } | null | undefined>;
  set(key: string, value: string, shared?: boolean): Promise<unknown>;
}

export async function restoreFromMirror(
  host: KeyValueHost | undefined,
  io: { isEmpty: () => Promise<boolean>; importJson: (json: string) => Promise<void> },
): Promise<boolean> {
  if (!host) return false;
  try {
    if (!(await io.isEmpty())) return false;
    const saved = await host.get(MIRROR_KEY, false);
    if (!saved?.value) return false;
    await io.importJson(saved.value);
    return true;
  } catch {
    return false;
  }
}

export function createMirrorWriter(
  host: KeyValueHost,
  opts: { snapshot: () => Promise<string>; onError: (message: string) => void; delayMs?: number },
) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let last = "";
  let running: Promise<void> = Promise.resolve();

  const write = async () => {
    try {
      const json = await opts.snapshot();
      if (json === last) return;
      await host.set(MIRROR_KEY, json, false);
      last = json;
    } catch {
      opts.onError("No pude actualizar la copia de seguridad en Claude. Exporta un respaldo a mano.");
    }
  };

  return {
    /** Called on every change; the write waits until the changes stop. */
    schedule() {
      clearTimeout(timer);
      timer = setTimeout(() => { timer = undefined; running = running.then(write); }, opts.delayMs ?? 2000);
    },
    /** Write now what is pending (tests, and page close). */
    async flush() {
      if (timer !== undefined) {
        clearTimeout(timer);
        timer = undefined;
        running = running.then(write);
      }
      return running;
    },
  };
}
