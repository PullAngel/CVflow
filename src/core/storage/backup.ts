/**
 * Full backup export / import.
 * Backups are plain JSON, versioned, validated with Zod on import.
 * API keys are deliberately excluded from backups.
 */
import { saveFile } from "../export/save";
import { BackupSchema, SCHEMA_VERSION, type Backup } from "../domain/model";
import { db, loadApplications, loadBase, loadKit, loadRestorePoints, loadSettings, saveApplications, saveBase, saveKit, saveRestorePoints, saveSettings } from "./db";

export async function createBackup(): Promise<Backup> {
  const [base, profiles, versions, settings, kit, applications, restorePoints] = await Promise.all([
    loadBase(),
    db.profiles.toArray(),
    db.versions.toArray(),
    loadSettings(),
    loadKit(),
    loadApplications(),
    loadRestorePoints(),
  ]);
  const { apiKeys: _omitted, ...safeSettings } = settings;
  return {
    app: "cvflow",
    schemaVersion: SCHEMA_VERSION,
    exportedAt: Date.now(),
    base,
    profiles,
    versions,
    kit,
    applications,
    restorePoints,
    settings: safeSettings,
  };
}

export async function downloadBackup(): Promise<void> {
  const backup = await createBackup();
  await saveFile(
    `cvflow-backup-${new Date().toISOString().slice(0, 10)}.json`,
    new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" }),
  );
}

export async function importBackup(json: string): Promise<{ ok: true } | { ok: false; error: string }> {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    return { ok: false, error: "El archivo no es un JSON válido." };
  }
  const parsed = BackupSchema.safeParse(raw);
  if (!parsed.success) {
    return { ok: false, error: "El archivo no es un respaldo de CVFlow válido o usa un esquema incompatible." };
  }
  const backup = parsed.data;
  // Future migrations hook: if (backup.schemaVersion < SCHEMA_VERSION) migrate(backup)
  await db.transaction("rw", db.kv, db.profiles, db.versions, async () => {
    await db.profiles.clear();
    await db.versions.clear();
    await saveBase(backup.base);
    await db.profiles.bulkPut(backup.profiles);
    await db.versions.bulkPut(backup.versions);
    // An older backup has no answer bank: keep the one on this device.
    if (backup.kit) await saveKit(backup.kit);
    // Same for the application log: an older backup has none.
    if (backup.applications) await saveApplications(backup.applications);
    if (backup.restorePoints) await saveRestorePoints(backup.restorePoints);
  });
  const current = await loadSettings();
  await saveSettings({ ...current, ...backup.settings, apiKeys: current.apiKeys });
  return { ok: true };
}
