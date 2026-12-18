/**
 * Storage layer — IndexedDB via Dexie.
 *
 * Design notes
 * ────────────
 * • Everything lives on-device. No network calls happen here, ever.
 * • The Dexie version number is our migration mechanism: bump it and add an
 *   `.upgrade()` block when the schema evolves.
 * • `serialize`/`deserialize` are intentional indirection points: adding
 *   at-rest encryption later means changing these two functions only.
 */
import { z } from "zod";
import Dexie, { type Table } from "dexie";
import { MemoryDb } from "./memoryDb";
import {
  type ProfessionalBase, type Profile, type Version, type Settings, type TailorSession,
  type ApplicationKit, ApplicationKitSchema, type RestorePoint, RestorePointSchema, type Application, ApplicationLogSchema, ProfessionalBaseSchema, SettingsSchema, TailorSessionSchema,
} from "../domain/model";

/** Encryption seam. Today: identity. Tomorrow: AES-GCM with a user passphrase. */
export const serialize = <T>(value: T): T => value;
export const deserialize = <T>(value: T): T => value;

interface KV { key: string; value: unknown }

class CVFlowDB extends Dexie {
  kv!: Table<KV, string>;               // base + settings (singletons)
  profiles!: Table<Profile, string>;
  versions!: Table<Version, string>;

  constructor() {
    super("cvflow");
    this.version(1).stores({
      kv: "key",
      profiles: "id, name, updatedAt",
      versions: "id, profileId, createdAt",
    });
  }
}

export let db: CVFlowDB = new CVFlowDB();

/**
 * Some hosts (a sandboxed frame) refuse IndexedDB. The caller finds that out
 * with `canUseIndexedDB` and switches to memory before anything is read.
 */
export function useMemoryStorage(): void {
  db = new MemoryDb() as unknown as CVFlowDB;
}

export async function canUseIndexedDB(timeoutMs = 2000): Promise<boolean> {
  try {
    await Promise.race([
      db.open(),
      new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), timeoutMs)),
    ]);
    return true;
  } catch {
    return false;
  }
}

const BASE_KEY = "professionalBase";
const SETTINGS_KEY = "settings";
const SESSION_KEY = "activeSession";
const KIT_KEY = "applicationKit";
const APPLICATIONS_KEY = "applications";
const POINTS_KEY = "restorePoints";

/* ------------------------------ Professional Base ------------------------- */

export async function loadBase(): Promise<ProfessionalBase> {
  const row = await db.kv.get(BASE_KEY);
  const parsed = ProfessionalBaseSchema.safeParse(deserialize(row?.value ?? {}));
  return parsed.success ? parsed.data : ProfessionalBaseSchema.parse({});
}

export async function saveBase(base: ProfessionalBase): Promise<void> {
  await db.kv.put({ key: BASE_KEY, value: serialize({ ...base, updatedAt: Date.now() }) });
}

/* -------------------------------- Answer bank ----------------------------- */

/** Empty when nothing was saved; the store then offers the default questions. */
export async function loadKit(): Promise<ApplicationKit> {
  const row = await db.kv.get(KIT_KEY);
  const parsed = ApplicationKitSchema.safeParse(deserialize(row?.value ?? {}));
  return parsed.success ? parsed.data : ApplicationKitSchema.parse({});
}

export async function saveKit(kit: ApplicationKit): Promise<void> {
  await db.kv.put({ key: KIT_KEY, value: serialize(kit) });
}

/* ------------------------------ Application log --------------------------- */

export async function loadApplications(): Promise<Application[]> {
  const row = await db.kv.get(APPLICATIONS_KEY);
  const parsed = ApplicationLogSchema.safeParse(deserialize(row?.value ?? {}));
  return parsed.success ? parsed.data.items : [];
}

export async function saveApplications(items: Application[]): Promise<void> {
  await db.kv.put({ key: APPLICATIONS_KEY, value: serialize({ items }) });
}

/* ----------------------------- Restore points ----------------------------- */

export async function loadRestorePoints(): Promise<RestorePoint[]> {
  const row = await db.kv.get(POINTS_KEY);
  const parsed = z.array(RestorePointSchema).safeParse(deserialize(row?.value ?? []));
  return parsed.success ? parsed.data : [];
}

export async function saveRestorePoints(points: RestorePoint[]): Promise<void> {
  await db.kv.put({ key: POINTS_KEY, value: serialize(points) });
}

/* ---------------------------------- Profiles ------------------------------ */

export const listProfiles = () => db.profiles.orderBy("name").toArray();
export const saveProfile = (p: Profile) => db.profiles.put({ ...p, updatedAt: Date.now() });
export const deleteProfile = async (idToDelete: string) => {
  await db.profiles.delete(idToDelete);
  await db.versions.where("profileId").equals(idToDelete).delete();
};

/* ---------------------------------- Versions ------------------------------ */

export const listVersions = () => db.versions.orderBy("createdAt").reverse().toArray();
export const saveVersion = (v: Version) => db.versions.put(v);
export const deleteVersion = (versionId: string) => db.versions.delete(versionId);
export const getVersion = (versionId: string) => db.versions.get(versionId);

/* ---------------------------------- Settings ------------------------------ */

export async function loadSettings(): Promise<Settings> {
  const row = await db.kv.get(SETTINGS_KEY);
  const parsed = SettingsSchema.safeParse(deserialize(row?.value ?? {}));
  return parsed.success ? parsed.data : SettingsSchema.parse({});
}

export async function saveSettings(s: Settings): Promise<void> {
  await db.kv.put({ key: SETTINGS_KEY, value: serialize(s) });
}

/* ------------------------------ Active session ---------------------------- */

/**
 * The in-progress adaptation session. Exactly one is stored at a time: it is
 * a resumption point, not a history (that is what `versions` is for).
 *
 * Read is defensive on purpose — a session written by an older build must
 * never break startup. If it does not validate, it is simply discarded and
 * the user starts fresh, which is strictly better than a crash on boot.
 */
export async function loadSession(): Promise<TailorSession | null> {
  const row = await db.kv.get(SESSION_KEY);
  if (!row) return null;
  const parsed = TailorSessionSchema.safeParse(deserialize(row.value));
  if (!parsed.success) {
    await clearSession();
    return null;
  }
  return parsed.data;
}

export async function saveSession(session: TailorSession): Promise<void> {
  await db.kv.put({ key: SESSION_KEY, value: serialize({ ...session, updatedAt: Date.now() }) });
}

export async function clearSession(): Promise<void> {
  await db.kv.delete(SESSION_KEY);
}

/* ----------------------------------- Reset -------------------------------- */

export async function wipeAllData(): Promise<void> {
  await db.transaction("rw", db.kv, db.profiles, db.versions, async () => {
    await db.kv.clear();
    await db.profiles.clear();
    await db.versions.clear();
  });
}
