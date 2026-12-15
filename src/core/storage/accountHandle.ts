/**
 * Where the rest of the app finds the account copy, if this build has one.
 * The artifact build sets it at startup; the installable app never does, and
 * everything that asks gets null.
 */
import type { AccountSync } from "./accountSync";

let current: AccountSync | null = null;
export const setAccountSync = (sync: AccountSync | null) => { current = sync; };
export const getAccountSync = (): AccountSync | null => current;
