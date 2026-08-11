/**
 * Session autosave.
 *
 * Keeps the in-progress adaptation recoverable after a tab close, a crash or
 * Android evicting the app from memory — without writing to IndexedDB on
 * every keystroke.
 *
 * Two guards make that cheap:
 *   • debounce, so a burst of edits collapses into one write;
 *   • a content comparison, so transient-only changes (busy/error toggling)
 *     never touch the disk at all.
 *
 * Kept out of the store on purpose: the store coordinates state, and wiring
 * persistence as a subscriber means no action has to remember to save.
 */
import { persistableSession, isSessionWorthKeeping, useApp } from "./store";
import * as storage from "../core/storage/db";

const DEBOUNCE_MS = 600;

export function startSessionAutosave(): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let lastWritten = "";
  let lastSeen: unknown = null;

  const unsubscribe = useApp.subscribe((state) => {
    if (!state.ready) return;

    const session = state.session;
    // Immer gives structural sharing, so an unchanged session keeps its
    // identity. Checking the reference first means editing the Professional
    // Base never serialises an unrelated in-progress session.
    if (session === lastSeen) return;
    lastSeen = session;
    // An untouched session is not worth persisting — and clearing it keeps a
    // stale resume prompt from appearing after the user starts over.
    if (!isSessionWorthKeeping(session)) {
      // Drop any pending write first: a debounced save queued moments ago
      // would otherwise land *after* the clear and resurrect the session the
      // user just discarded.
      clearTimeout(timer);
      if (lastWritten !== "") {
        lastWritten = "";
        void storage.clearSession();
      }
      return;
    }

    const payload = persistableSession(session);
    const serialized = JSON.stringify(payload);
    if (serialized === lastWritten) return;
    lastWritten = serialized;

    clearTimeout(timer);
    timer = setTimeout(() => { void storage.saveSession(payload); }, DEBOUNCE_MS);
  });

  return () => {
    clearTimeout(timer);
    unsubscribe();
  };
}
