/**
 * App store (Zustand + Immer). Thin coordination layer between UI, storage
 * and the tailor pipeline. Contains no business rules — those live in
 * src/core, which stays free of React, DOM and storage concerns.
 *
 * Immer is used deliberately: session and snapshot updates are deeply
 * nested, and hand-written spread chains (`{...a, b:{...a.b, c:{...}}}`) are
 * a classic source of silent bugs when one level is forgotten. Recipes here
 * read as mutations but produce immutable updates.
 */
import { create } from "zustand";
import { immer } from "zustand/middleware/immer";
import {
  id, JobPostingSchema, ProfessionalBaseSchema, RestorePointSchema, SettingsSchema,
  type ChangeProposal, type CompanionDocs, type JobPosting,
  type Profile, type ProfessionalBase, type ResumeSnapshot, type Settings,
  type TailorSession, type TailorStep, type Version, type ApplicationKit, type Application, type RestorePoint,
} from "../core/domain/model";
import { AIProviderError } from "../core/ai/AIProvider";
import * as store from "../core/storage/db";
import { buildItemCatalog, buildResume } from "../core/tailor/buildResume";
import { isPhoto, photoFor } from "../core/photo";
import { withPoint } from "../core/restore";
import type { ValidationResult } from "../core/tailor/proposals";
import type { ImportResult } from "../core/import/importPlan";
import { applyProposals, forReview, withConfirmed } from "../core/tailor/proposals";
import { supportedKeywords } from "../core/tailor/evidence";
import {
  analyzeJob, draftAnswer, generateCompanionDocs, proposeChanges, proposeSummary, proposeTranslations, searchJobs,
  type CheckedText,
} from "../core/tailor/pipeline";
import type { StylePick } from "../core/style/styles";
import { missingTranslations, withTranslations, type TranslationProposal } from "../core/i18n/english";
import type { FoundJob } from "../core/search/reverseSearch";
import { readFilters, type SearchFilters } from "../core/search/filters";
import { buildDemoBase, buildDemoProfiles } from "../core/demo/demoData";
import { defaultKit, withNewQuestions } from "../core/kit/answers";
import { getAccountSync } from "../core/storage/accountHandle";
import { isoDay, trackApplication, withCvCopy } from "../core/applications/applications";

export type { TailorStep };

/** The import that the banner offers to undo. */
export interface LastImport { pointId: string; at: number; message: string }

const LAST_IMPORT_KEY = "cvflow-ultima-importacion";
const loadLastImport = (): LastImport | null => {
  try {
    const v = JSON.parse(localStorage.getItem(LAST_IMPORT_KEY) ?? "null") as LastImport | null;
    return v && typeof v.pointId === "string" ? v : null;
  } catch { return null; }
};
const saveLastImport = (v: LastImport | null) => {
  try {
    if (v) localStorage.setItem(LAST_IMPORT_KEY, JSON.stringify(v)); else localStorage.removeItem(LAST_IMPORT_KEY);
  } catch { /* the point stays in Ajustes either way */ }
};

/**
 * Persisted session plus transient runtime flags. `busy` and `error` are
 * intentionally excluded from what gets written to disk: a restored session
 * is never in flight, and reviving a stale error would confuse the user.
 */
export interface SessionState extends TailorSession {
  busy: boolean;
  error: string;
}

const emptyJob = (): JobPosting =>
  JobPostingSchema.parse({ id: id(), rawText: "", createdAt: Date.now() });

const emptySession = (): SessionState => ({
  step: "input", job: emptyJob(), analysis: null, proposals: [], discarded: [],
  baseSnapshot: null, finalSnapshot: null, companion: null,
  versionId: "", contact: "", profileId: "", updatedAt: 0, busy: false, error: "",
});

/** Strip runtime-only fields before persisting. */
export const persistableSession = (s: SessionState): TailorSession => {
  const { busy: _busy, error: _error, ...persistable } = s;
  return persistable;
};

/** A session worth restoring — anything the user would hate to retype. */
export const isSessionWorthKeeping = (s: SessionState): boolean =>
  s.job.rawText.trim().length > 0 || s.finalSnapshot !== null || s.proposals.length > 0;

interface AppState {
  ready: boolean;
  base: ProfessionalBase;
  profiles: Profile[];
  versions: Version[];
  applications: Application[];
  settings: Settings;
  kit: ApplicationKit;
  /** Copies of the Base and profiles kept before risky changes, newest first. */
  restorePoints: RestorePoint[];
  selectedProfileId: string;
  session: SessionState;
  /** True when a restored session was picked up on startup. */
  sessionRestored: boolean;

  init(): Promise<void>;
  setBase(base: ProfessionalBase): Promise<void>;
  /** Save what importing a CV produced: a copy of what was there first, then the Base and every profile it touched. */
  commitImport(result: ImportResult, reason: string): Promise<void>;
  /** Keep a copy of the Base and the profiles as they are now; returns its id. */
  savePoint(reason: string): Promise<string>;
  /**
   * The import that can still be undone in one step. Kept in the store, not in
   * the page that showed it, so changing tabs does not lose the button.
   */
  lastImport: LastImport | null;
  /** What the banner says about the last import. */
  describeLastImport(message: string): void;
  /** Go back to the copy taken just before the last import. */
  undoLastImport(): Promise<void>;
  dismissLastImport(): void;
  /** Go back to a copy; what is there now is kept as a new point first. */
  restoreFromPoint(pointId: string): Promise<void>;
  deletePoint(pointId: string): Promise<void>;
  saveProfile(p: Profile): Promise<void>;
  /** Use the Base photo in this profile's CV or not; also updates the CV under review. */
  setProfilePhoto(profileId: string, on: boolean): Promise<void>;
  /** Which saved photo this profile's CV carries; undefined goes back to the default. */
  setProfilePhotoId(profileId: string, photoId: string | undefined): Promise<void>;
  removeProfile(profileId: string): Promise<void>;
  selectProfile(profileId: string): Promise<void>;
  setSettings(s: Settings): Promise<void>;
  setKit(kit: ApplicationKit): Promise<void>;
  /** Create or update an application; returns it. */
  saveApplication(a: Partial<Application> & { id?: string }): Promise<Application>;
  removeApplication(applicationId: string): Promise<void>;
  /** Note a job as "preparando" if it is not there yet; keeps the résumé copy of the current session. */
  trackApplication(job: { company?: string; role?: string; url?: string; profileName?: string }): Promise<Application | undefined>;
  /** Reverse search results; kept here so switching tabs does not repeat a costly search. */
  search: { busy: boolean; error: string; jobs: FoundJob[]; at: number; hidden: number; failed: string[] };
  /** What the search is narrowed to; remembered between visits. */
  searchFilters: SearchFilters;
  setSearchFilters(patch: Partial<SearchFilters>): void;
  /** A line the whole app shows, for things the person must know (storage, copies). */
  notice: string;
  setNotice(text: string): void;
  runSearch(): Promise<void>;
  cancelSearch(): void;
  /** Start a tailoring from a found posting; the person pastes the full text next. */
  adaptToFound(job: FoundJob): Promise<void>;

  loadDemo(): Promise<void>;
  removeDemo(): Promise<void>;

  /** Ask for English versions of every text the English CVs would still show in Spanish. Saves nothing. */
  proposeMissingTranslations(signal?: AbortSignal, onProgress?: (done: number, total: number) => void): Promise<TranslationProposal[]>;
  /** Save translations the person accepted; an empty text removes one. */
  saveTranslations(accepted: { source: string; text: string }[]): Promise<void>;

  startAnalysis(): Promise<void>;
  startManual(): void;
  cancelAnalysis(): void;
  answerQuestions(answers: string): Promise<void>;
  setProposalStatus(proposalId: string, status: ChangeProposal["status"], editedAfter?: string): void;
  setAllProposals(status: ChangeProposal["status"]): void;
  applyAccepted(): void;
  updateFinalSnapshot(s: ResumeSnapshot): void;
  /** Write the companion documents; `pick` changes the style of this one use only. */
  /** The same posting and answers, written by the stronger model, to put side by side. Changes nothing. */
  compareWriters(signal?: AbortSignal): Promise<ValidationResult>;
  buildCompanion(pick?: StylePick): Promise<void>;
  /** Propose a «Sobre mí» for a profile in a style. Nothing is saved. */
  writeSummary(profile: Profile, pick?: StylePick, signal?: AbortSignal): Promise<CheckedText>;
  /** Draft an answer for the bank. Nothing is saved. */
  writeAnswer(question: string, profileId: string, pick?: StylePick, signal?: AbortSignal): Promise<{ short: CheckedText; long: CheckedText }>;
  /** Returns the saved version's id. */
  saveCurrentVersion(label?: string): Promise<string | undefined>;
  markSent(versionId: string, contact: string): Promise<void>;
  deleteVersion(versionId: string): Promise<void>;
  restoreVersion(v: Version): void;
  resetSession(): Promise<void>;
  dismissRestoreNotice(): void;
  setSessionStep(step: TailorStep): void;
  wipeEverything(): Promise<void>;
  updateSessionJob(patch: Partial<JobPosting>): void;
  updateSessionContact(contact: string): void;
}

const FILTERS_KEY = "cvflow-filtros";
const loadFilters = (): SearchFilters => {
  try { return readFilters(JSON.parse(localStorage.getItem(FILTERS_KEY) ?? "null")); } catch { return readFilters(null); }
};
const saveFilters = (f: SearchFilters) => {
  try { localStorage.setItem(FILTERS_KEY, JSON.stringify(f)); } catch { /* remembering is a courtesy */ }
};

export const useApp = create<AppState>()(immer((set, get) => {
  /**
   * In-flight request handle. Kept outside the store because an
   * AbortController is a mutable, non-serialisable resource — putting it in
   * state would break Immer's structural sharing and the session snapshot.
   */
  let inFlight: AbortController | null = null;
  let searchInFlight: AbortController | null = null;
  /**
   * Whether the current abort came from the user pressing "Cancelar".
   * This cannot be inferred from `signal.aborted`: the request deadline
   * aborts the very same signal, so treating "aborted" as "cancelled" would
   * silently swallow a genuine 60-second timeout and leave the user staring
   * at a screen that looks frozen.
   */
  let userCancelled = false;

  /**
   * Shared AI-failure handler. If the favorite model was retired by the
   * vendor, forget it and invalidate the discovery cache so Settings
   * re-discovers automatically — the app never stays broken because a
   * vendor renamed a model.
   */
  const aiFail = async (e: unknown): Promise<string> => {
    if (e instanceof AIProviderError && e.code === "model-unavailable") {
      const settings = get().settings;
      const providerId = settings.aiProviderId;
      const { [providerId]: _fav, ...favoriteModels } = settings.favoriteModels;
      const { [providerId]: _cache, ...discoveredModels } = settings.discoveredModels;
      const next = { ...settings, favoriteModels, discoveredModels };
      await store.saveSettings(next);
      set((s) => { s.settings = next; });
      return e.message;
    }
    // A cancelled request is a user decision, not an error to report.
    if (userCancelled) return "";
    return e instanceof Error ? e.message : "Error inesperado.";
  };

  const activeProfile = (): Profile | undefined =>
    get().profiles.find((p) => p.id === get().selectedProfileId);

  /** The CV under review carries the photo its profile asks for, or none. */
  const syncSnapshotPhoto = (profileId: string) => {
    const profile = get().profiles.find((p) => p.id === profileId);
    if (!profile) return;
    const photo = photoFor(get().base.personal, profile);
    const on = profile.showPhoto !== false && isPhoto(photo);
    set((s) => {
      for (const snap of [s.session.baseSnapshot, s.session.finalSnapshot]) {
        if (!snap) continue;
        if (on) snap.photo = photo; else delete snap.photo;
      }
    });
  };

  return {
    ready: false,
    base: ProfessionalBaseSchema.parse({}),
    profiles: [],
    versions: [],
    applications: [],
    settings: SettingsSchema.parse({}),
    kit: defaultKit(),
    restorePoints: [],
    search: { busy: false, error: "", jobs: [], at: 0, hidden: 0, failed: [] },
    searchFilters: loadFilters(),
    setSearchFilters(patch) {
      const next = readFilters({ ...get().searchFilters, ...patch });
      saveFilters(next);
      set((s) => { s.searchFilters = next; });
    },
    notice: "",
    setNotice(text) { set((s) => { s.notice = text; }); },
    selectedProfileId: "",
    session: emptySession(),
    sessionRestored: false,

    async init() {
      const [base, profiles, versions, settings, saved, kit, applications] = await Promise.all([
        store.loadBase(), store.listProfiles(), store.listVersions(),
        store.loadSettings(), store.loadSession(), store.loadKit(), store.loadApplications(),
      ]);
      const restorePoints = await store.loadRestorePoints();
      // Preselect the profile the user last tailored with; fall back to the
      // first one so a fresh install still lands somewhere sensible.
      const remembered = profiles.some((p) => p.id === settings.lastProfileId)
        ? settings.lastProfileId
        : profiles[0]?.id ?? "";
      const restorable = saved
        && (saved.profileId === "" || profiles.some((p) => p.id === saved.profileId));

      set((s) => {
        s.base = base;
        s.profiles = profiles;
        s.versions = versions;
        s.applications = applications;
        s.restorePoints = restorePoints;
        s.settings = settings;
        if (kit.answers.length) s.kit = withNewQuestions(kit);
        s.selectedProfileId = restorable && saved!.profileId ? saved!.profileId : remembered;
        s.session = restorable ? { ...saved!, busy: false, error: "" } : emptySession();
        s.sessionRestored = Boolean(restorable) && isSessionWorthKeeping(s.session);
        // The undo survives a reload only while its copy still exists.
        const lastImport = loadLastImport();
        s.lastImport = lastImport && restorePoints.some((p) => p.id === lastImport.pointId) ? lastImport : null;
        s.ready = true;
      });
      // A session referencing a profile that no longer exists is unusable.
      if (saved && !restorable) await store.clearSession();
    },

    async setBase(base) {
      await store.saveBase(base);
      set((s) => { s.base = { ...base, updatedAt: Date.now() }; });
    },

    async commitImport(result, reason) {
      const pointId = await get().savePoint(reason);
      await get().setBase(result.base);
      const before = new Map(get().profiles.map((p) => [p.id, JSON.stringify(p)]));
      for (const p of result.profiles) if (before.get(p.id) !== JSON.stringify(p)) await get().saveProfile(p);
      if (result.newProfileId) await get().selectProfile(result.newProfileId);
      const lastImport: LastImport = { pointId, at: Date.now(), message: "" };
      saveLastImport(lastImport);
      set((s) => { s.lastImport = lastImport; });
    },

    lastImport: null,

    describeLastImport(message) {
      const current = get().lastImport;
      if (!current) return;
      const next = { ...current, message };
      saveLastImport(next);
      set((s) => { s.lastImport = next; });
    },

    async undoLastImport() {
      const current = get().lastImport;
      if (!current) return;
      // Cleared first: a second press must not restore twice.
      get().dismissLastImport();
      if (get().restorePoints.some((p) => p.id === current.pointId)) await get().restoreFromPoint(current.pointId);
    },

    dismissLastImport() {
      saveLastImport(null);
      set((s) => { s.lastImport = null; });
    },

    async savePoint(reason) {
      const { base, profiles } = get();
      const points = withPoint(get().restorePoints, RestorePointSchema.parse({
        id: id(), at: Date.now(), reason, base: structuredClone(base), profiles: structuredClone(profiles),
      }));
      await store.saveRestorePoints(points);
      set((s) => { s.restorePoints = points; });
      return points[0].id;
    },

    async restoreFromPoint(pointId) {
      const point = get().restorePoints.find((p) => p.id === pointId);
      if (!point) return;
      await get().savePoint(`Antes de volver a «${point.reason}»`);
      await store.saveBase(point.base);
      for (const p of point.profiles) await store.saveProfile(p);
      // A profile made after the copy goes too, unless CVs were saved with it.
      const versions = await store.listVersions();
      for (const p of get().profiles) {
        if (!point.profiles.some((q) => q.id === p.id) && !versions.some((v) => v.profileId === p.id)) await store.deleteProfile(p.id);
      }
      const profiles = await store.listProfiles();
      set((s) => {
        s.base = { ...point.base, updatedAt: Date.now() };
        s.profiles = profiles;
        if (!profiles.some((p) => p.id === s.selectedProfileId)) s.selectedProfileId = profiles[0]?.id ?? "";
      });
    },

    async deletePoint(pointId) {
      const points = get().restorePoints.filter((p) => p.id !== pointId);
      await store.saveRestorePoints(points);
      set((s) => { s.restorePoints = points; });
      if (get().lastImport?.pointId === pointId) get().dismissLastImport();
    },

    async saveProfile(p) {
      await store.saveProfile(p);
      const profiles = await store.listProfiles();
      set((s) => {
        s.profiles = profiles;
        if (!s.selectedProfileId) s.selectedProfileId = p.id;
      });
    },

    async setProfilePhoto(profileId, on) {
      const profile = get().profiles.find((p) => p.id === profileId);
      if (!profile) return;
      await get().saveProfile({ ...profile, showPhoto: on, updatedAt: Date.now() });
      syncSnapshotPhoto(profileId);
    },

    async setProfilePhotoId(profileId, photoId) {
      const profile = get().profiles.find((p) => p.id === profileId);
      if (!profile) return;
      await get().saveProfile({ ...profile, photoId, updatedAt: Date.now() });
      syncSnapshotPhoto(profileId);
    },

    async removeProfile(profileId) {
      await store.deleteProfile(profileId);
      const [profiles, versions] = await Promise.all([store.listProfiles(), store.listVersions()]);
      set((s) => {
        s.profiles = profiles;
        s.versions = versions;
        if (s.selectedProfileId === profileId) s.selectedProfileId = profiles[0]?.id ?? "";
      });
    },

    async selectProfile(profileId) {
      set((s) => { s.selectedProfileId = profileId; });
      const settings = { ...get().settings, lastProfileId: profileId };
      await store.saveSettings(settings);
      set((s) => { s.settings = settings; });
    },

    async setSettings(next) {
      await store.saveSettings(next);
      set((s) => { s.settings = next; });
    },

    async setKit(kit) {
      set((s) => { s.kit = kit; });
      await store.saveKit(kit);
    },

    async runSearch() {
      const { base, profiles, kit, settings } = get();
      const controller = new AbortController();
      searchInFlight = controller;
      userCancelled = false;
      set((s) => { s.search.busy = true; s.search.error = ""; });
      try {
        const { jobs, hidden, failed } = await searchJobs(base, profiles, kit.preferences, settings, get().searchFilters, controller.signal);
        set((s) => { s.search = { busy: false, error: "", jobs, at: Date.now(), hidden, failed }; });
      } catch (e) {
        const error = await aiFail(e);
        set((s) => { s.search.busy = false; s.search.error = error; });
      } finally {
        if (searchInFlight === controller) searchInFlight = null;
      }
    },

    cancelSearch() {
      userCancelled = true;
      searchInFlight?.abort();
    },

    async adaptToFound(job) {
      if (get().session.step !== "input") await get().resetSession();
      await get().selectProfile(job.bestProfileId);
      get().updateSessionJob({
        rawText: [job.title, job.company, job.summary].filter(Boolean).join("\n"),
        company: job.company,
        url: job.url,
      });
      // Adapting it is the first step of applying: note it as "preparando".
      await get().trackApplication({ company: job.company, role: job.title, url: job.url, profileName: job.bestProfileName });
    },

    async loadDemo() {
      if (get().base.experiences.length || get().base.personal.fullName) await get().savePoint("Antes de cargar la demo");
      await store.saveBase(buildDemoBase());
      for (const p of buildDemoProfiles()) await store.saveProfile(p);
      const settings = { ...get().settings, demoLoaded: true };
      await store.saveSettings(settings);
      const [base, profiles] = await Promise.all([store.loadBase(), store.listProfiles()]);
      set((s) => {
        s.base = base;
        s.profiles = profiles;
        s.settings = settings;
        s.selectedProfileId = profiles[0]?.id ?? "";
      });
    },

    async removeDemo() {
      await get().savePoint("Antes de quitar la demo");
      const points = get().restorePoints;
      await store.wipeAllData();
      await store.saveRestorePoints(points);
      const { apiKeys, aiProviderId, favoriteModels, discoveredModels } = get().settings;
      const settings = SettingsSchema.parse({ apiKeys, aiProviderId, favoriteModels, discoveredModels });
      await store.saveSettings(settings);
      set((s) => {
        s.base = ProfessionalBaseSchema.parse({});
        s.profiles = [];
        s.versions = [];
        s.applications = [];
        s.settings = settings;
        s.kit = defaultKit();
        s.selectedProfileId = "";
        s.session = emptySession();
        s.sessionRestored = false;
      });
      get().dismissLastImport();
    },

    async proposeMissingTranslations(signal, onProgress) {
      const { base, profiles, settings } = get();
      const missing = missingTranslations(base, profiles);
      if (!missing.length) return [];
      return proposeTranslations(missing, settings, signal, onProgress);
    },

    async saveTranslations(accepted) {
      if (!accepted.length) return;
      await get().setBase(withTranslations(get().base, accepted));
    },

    updateSessionJob(patch) {
      set((s) => { Object.assign(s.session.job, patch); });
    },

    updateSessionContact(contact) {
      set((s) => { s.session.contact = contact; });
    },

    /**
     * Manual mode: resolve the résumé straight from base + profile rules and
     * jump to editing. No API key, no network, no proposals — the guaranteed
     * floor of usefulness when the AI is unavailable or unwanted.
     */
    startManual() {
      const profile = activeProfile();
      if (!profile) return;
      const snapshot = buildResume(get().base, profile);
      set((s) => {
        s.session.baseSnapshot = snapshot;
        s.session.finalSnapshot = structuredClone(snapshot);
        s.session.proposals = [];
        s.session.discarded = [];
        s.session.analysis = null;
        s.session.profileId = profile.id;
        s.session.step = "edit";
        s.session.error = "";
        s.session.busy = false;
      });
    },

    cancelAnalysis() {
      userCancelled = true;
      inFlight?.abort();
      set((s) => {
        s.session.busy = false;
        s.session.error = "";
        if (s.session.step === "analyzing") s.session.step = "input";
      });
    },

    async startAnalysis() {
      const profile = activeProfile();
      if (!profile) return;
      const controller = new AbortController();
      inFlight = controller;
      userCancelled = false;
      set((s) => {
        s.session.busy = true;
        s.session.error = "";
        s.session.step = "analyzing";
        s.session.profileId = profile.id;
      });
      try {
        const { base, settings, session } = get();
        const analysis = await analyzeJob(session.job, base, profile, settings, controller.signal, get().kit);
        const baseSnapshot = buildResume(base, profile);
        baseSnapshot.atsKeywords = supportedKeywords(analysis.atsKeywords, base);

        if (analysis.questions.length > 0) {
          set((s) => {
            s.session.analysis = analysis;
            s.session.baseSnapshot = baseSnapshot;
            s.session.busy = false;
            s.session.step = "questions";
          });
          return;
        }
        const found = await proposeChanges(
          baseSnapshot, analysis, profile, base, settings, "", controller.signal, { job: session.job, kit: get().kit },
        );
        set((s) => {
          s.session.analysis = analysis;
          s.session.baseSnapshot = baseSnapshot;
          Object.assign(s.session, forReview(found, settings.reviewAllProposals), { answers: "" });
          s.session.busy = false;
          s.session.step = "review";
        });
      } catch (e) {
        const error = await aiFail(e);
        set((s) => {
          s.session.busy = false;
          s.session.step = "input";
          s.session.error = error;
        });
      } finally {
        if (inFlight === controller) inFlight = null;
      }
    },

    async answerQuestions(answers) {
      const profile = activeProfile();
      const { base, settings, session } = get();
      if (!profile || !session.analysis || !session.baseSnapshot) return;
      const controller = new AbortController();
      inFlight = controller;
      userCancelled = false;
      // What they just told may have gone into their Base: the CV starts from it.
      const baseSnapshot = { ...buildResume(base, profile), atsKeywords: session.baseSnapshot.atsKeywords };
      set((s) => { s.session.busy = true; s.session.error = ""; s.session.baseSnapshot = baseSnapshot; });
      try {
        const found = await proposeChanges(
          baseSnapshot, session.analysis, profile, base, settings, answers, controller.signal, { job: session.job, kit: get().kit },
        );
        set((s) => {
          Object.assign(s.session, forReview(found, settings.reviewAllProposals), { answers });
          s.session.busy = false;
          s.session.step = "review";
        });
      } catch (e) {
        const error = await aiFail(e);
        set((s) => { s.session.busy = false; s.session.error = error; });
      } finally {
        if (inFlight === controller) inFlight = null;
      }
    },

    setProposalStatus(proposalId, status, editedAfter) {
      set((s) => {
        const p = s.session.proposals.find((x) => x.id === proposalId);
        if (!p) return;
        p.status = status;
        if (editedAfter !== undefined) p.after = editedAfter;
      });
      // "Yes, that's right" is worth remembering: it is not asked again while
      // the line it was said about stays the same.
      const p = get().session.proposals.find((x) => x.id === proposalId);
      if (p?.confirm?.length && status === "accepted") {
        const next = withConfirmed(get().base, p);
        if (next !== get().base) void get().setBase(next);
      }
    },

    setAllProposals(status) {
      set((s) => {
        for (const p of s.session.proposals) {
          // "Accept all" never sweeps in a flagged overstatement.
          // nor what only the person can vouch for.
          if (status === "accepted" && (p.warnings.length || p.confirm?.length)) continue;
          p.status = status;
        }
      });
    },

    applyAccepted() {
      const profile = activeProfile();
      const { session, base } = get();
      if (!session.baseSnapshot || !profile) return;
      const catalog = buildItemCatalog(base, profile);
      const finalSnapshot = applyProposals(session.baseSnapshot, session.proposals, catalog);
      set((s) => {
        s.session.finalSnapshot = finalSnapshot;
        s.session.step = "edit";
      });
    },

    updateFinalSnapshot(snapshot) {
      set((s) => { s.session.finalSnapshot = snapshot; });
    },

    async writeSummary(profile, pick, signal) {
      return proposeSummary(get().base, profile, get().settings, pick, signal);
    },

    async writeAnswer(question, profileId, pick, signal) {
      const profile = get().profiles.find((p) => p.id === profileId);
      return draftAnswer(question, get().base, profile, get().settings, pick, signal);
    },

    async compareWriters(signal) {
      const profile = activeProfile();
      const { base, settings, session, kit } = get();
      if (!profile || !session.analysis || !session.baseSnapshot) throw new Error("No hay un aviso para comparar.");
      return proposeChanges(session.baseSnapshot, session.analysis, profile, base, settings, session.answers ?? "", signal,
        { job: session.job, kit, effort: settings.deepTailor ? "fast" : "deep" });
    },

    async buildCompanion(pick) {
      const profile = activeProfile();
      const { base, settings, session } = get();
      if (!profile || !session.finalSnapshot || !session.analysis) return;
      const controller = new AbortController();
      inFlight = controller;
      userCancelled = false;
      set((s) => { s.session.busy = true; s.session.error = ""; });
      try {
        const companion: CompanionDocs = await generateCompanionDocs(
          session.finalSnapshot, session.analysis, session.job, profile, base, settings, controller.signal, pick,
        );
        set((s) => { s.session.companion = companion; s.session.busy = false; });
      } catch (e) {
        const error = await aiFail(e);
        set((s) => { s.session.busy = false; s.session.error = error; });
      } finally {
        if (inFlight === controller) inFlight = null;
      }
    },

    async saveCurrentVersion(label) {
      const profile = activeProfile();
      const session = get().session;
      if (!profile || !session.finalSnapshot) return;
      const version: Version = {
        id: id(),
        profileId: profile.id,
        profileName: profile.name,
        jobCompany: session.job.company,
        jobTitle: session.analysis?.roleTitle ?? "",
        label: label || `${profile.name}${session.job.company ? ` · ${session.job.company}` : ""}`,
        createdAt: Date.now(),
        snapshot: session.finalSnapshot,
        analysis: session.analysis,
        proposals: session.proposals,
        sentAt: null,
        contact: "",
      };
      await store.saveVersion(version);
      const versions = await store.listVersions();
      set((s) => { s.versions = versions; s.session.versionId = version.id; });
      // The application for this posting keeps its own copy of what was exported.
      const job = { company: session.job.company, role: session.analysis?.roleTitle || session.job.reading?.title || "", url: session.job.url, profileName: profile.name };
      const { items, application } = trackApplication(get().applications, job, Date.now());
      if (application) {
        const list = items.map((a) => (a.id === application.id ? withCvCopy({ ...a, profileName: profile.name }, session.finalSnapshot!, version.id, Date.now()) : a));
        await store.saveApplications(list);
        set((s) => { s.applications = list; });
      }
      return version.id;
    },

    async saveApplication(patch) {
      const now = Date.now();
      const current = get().applications;
      const existing = patch.id ? current.find((a) => a.id === patch.id) : undefined;
      const base: Application = existing ?? {
        id: patch.id ?? id(), company: "", role: "", url: "", status: "preparando", sentDate: "", notes: "", contact: "",
        profileName: "", nextStep: "", nextDate: "", createdAt: now, updatedAt: now, versionId: "", cvCopy: null, cvCopyAt: 0,
      };
      const merged: Application = { ...base, ...patch, id: base.id, createdAt: base.createdAt, updatedAt: now };
      // Sending it sets its date once; going back to "preparando" keeps it.
      if (merged.status !== "preparando" && !merged.sentDate) merged.sentDate = isoDay(now);
      const items = existing ? current.map((a) => (a.id === merged.id ? merged : a)) : [merged, ...current];
      await store.saveApplications(items);
      set((st) => { st.applications = items; });
      return merged;
    },

    async removeApplication(applicationId) {
      const items = get().applications.filter((a) => a.id !== applicationId);
      await store.saveApplications(items);
      set((st) => { st.applications = items; });
    },

    async trackApplication(job) {
      const now = Date.now();
      const { items, application, created } = trackApplication(get().applications, job, now);
      if (!application) return undefined;
      // The résumé being worked on is copied the first time and refreshed when it changes.
      const snapshot = get().session.finalSnapshot;
      const next = snapshot ? withCvCopy(application, snapshot, get().session.versionId || application.versionId, now) : application;
      const changed = created || (snapshot !== null && JSON.stringify(application.cvCopy) !== JSON.stringify(snapshot));
      if (!changed) return application;
      const list = items.map((a) => (a.id === next.id ? next : a));
      await store.saveApplications(list);
      set((st) => { st.applications = list; });
      return next;
    },

    async markSent(versionId, contact) {
      const version = await store.getVersion(versionId);
      if (!version) return;
      await store.saveVersion({ ...version, sentAt: Date.now(), contact: contact.trim() });
      const versions = await store.listVersions();
      set((s) => { s.versions = versions; });
    },

    async deleteVersion(versionId) {
      await store.deleteVersion(versionId);
      const versions = await store.listVersions();
      set((s) => { s.versions = versions; });
    },

    restoreVersion(v) {
      set((s) => {
        if (v.profileId) s.selectedProfileId = v.profileId;
        s.session = {
          ...emptySession(),
          step: "edit",
          analysis: v.analysis,
          proposals: v.proposals,
          baseSnapshot: v.snapshot,
          finalSnapshot: structuredClone(v.snapshot),
          job: { ...emptyJob(), company: v.jobCompany },
          profileId: v.profileId,
        };
        s.sessionRestored = false;
      });
    },

    setSessionStep(step) {
      set((s) => { s.session.step = step; });
    },

    dismissRestoreNotice() {
      set((s) => { s.sessionRestored = false; });
    },

    async resetSession() {
      userCancelled = true;
      inFlight?.abort();
      await store.clearSession();
      set((s) => { s.session = emptySession(); s.sessionRestored = false; });
    },

    async wipeEverything() {
      const local = async () => {
        await store.wipeAllData();
        const settings = SettingsSchema.parse({});
        await store.saveSettings(settings);
        set((s) => {
          s.base = ProfessionalBaseSchema.parse({});
          s.profiles = [];
          s.versions = [];
          s.applications = [];
          s.restorePoints = [];
          s.settings = settings;
          s.kit = defaultKit();
          s.selectedProfileId = "";
          s.session = emptySession();
          s.sessionRestored = false;
        });
        get().dismissLastImport();
      };
      // With an account copy, it goes too: otherwise it would bring everything back.
      const account = getAccountSync();
      if (account) await account.wipeAll(local);
      else await local();
    },
  };
}));
