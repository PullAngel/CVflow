/**
 * What happens when a CV is brought in: which entries are already there, what
 * to do with each, and which profile receives the result. Nothing here deletes
 * or overwrites what the person already has; the worst a decision can do is
 * add something they then remove.
 */
import { ProfessionalBaseSchema, ProfileSchema, id, type ProfessionalBase, type Profile } from "../domain/model";
import { mergeImport, type Candidate, type CandidateSection, type ImportDraft } from "./cvImport";

export type Decision = "add" | "merge" | "skip";
export type MatchStatus = "new" | "same" | "similar";

export interface Match {
  status: MatchStatus;
  /** The entry already in the Base that this one repeats or resembles. */
  existingId?: string;
  existingTitle?: string;
}

export type Destination =
  | { kind: "general" }
  | { kind: "profile"; profileId: string }
  /** `onlyThis`: the new profile shows only what came from this CV, not the rest of the Base. */
  | { kind: "new-profile"; name: string; onlyThis: boolean };

export interface ImportPlan {
  decisions: ReadonlyMap<string, Decision>;
  destination: Destination;
  replacePersonal: boolean;
  photo?: string;
  photoAsDefault?: boolean;
}

/* -------------------------------- comparing -------------------------------- */

const norm = (s: unknown) =>
  String(s ?? "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9+#]+/g, " ").trim();
const tokens = (s: unknown) => new Set(norm(s).split(" ").filter(Boolean));

function jaccard(a: Set<string>, b: Set<string>): number {
  if (!a.size || !b.size) return 0;
  let shared = 0;
  for (const t of a) if (b.has(t)) shared++;
  return shared / (a.size + b.size - shared);
}
const subset = (a: Set<string>, b: Set<string>) => a.size > 0 && b.size > 0 && ([...a].every((t) => b.has(t)) || [...b].every((t) => a.has(t)));

type Item = Record<string, unknown> & { id: string };
const itemsOf = (base: ProfessionalBase, section: CandidateSection) => base[section] as unknown as Item[];

const titleOf = (section: CandidateSection, e: Item): string =>
  section === "experiences" ? `${e.role} — ${e.company}`
  : section === "education" ? [e.degree, e.institution].filter(Boolean).join(" — ")
  : String(e.name ?? "");

function compare(section: CandidateSection, incoming: Item, existing: Item): MatchStatus {
  if (section === "experiences") {
    if (norm(incoming.role) === norm(existing.role) && norm(incoming.company) === norm(existing.company)) return "same";
    const sameCompany = subset(tokens(incoming.company), tokens(existing.company));
    const sameRole = jaccard(tokens(incoming.role), tokens(existing.role)) >= 0.3;
    const sameStart = Boolean(incoming.startDate) && incoming.startDate === existing.startDate;
    return sameCompany && (sameRole || sameStart) ? "similar" : "new";
  }
  if (section === "education") {
    if (norm(incoming.degree) === norm(existing.degree) && norm(incoming.institution) === norm(existing.institution)) return "same";
    return subset(tokens(incoming.institution), tokens(existing.institution)) && jaccard(tokens(incoming.degree), tokens(existing.degree)) >= 0.5 ? "similar" : "new";
  }
  if (norm(incoming.name) === norm(existing.name)) return "same";
  return section === "skills" ? "new" : jaccard(tokens(incoming.name), tokens(existing.name)) >= 0.75 ? "similar" : "new";
}

/** For every candidate: new, the same thing, or a resemblance to something already in the Base. */
export function matchCandidates(base: ProfessionalBase, candidates: readonly Candidate[]): Map<string, Match> {
  const out = new Map<string, Match>();
  for (const c of candidates) {
    let best: Match = { status: "new" };
    for (const existing of itemsOf(base, c.section)) {
      const status = compare(c.section, c.value, existing);
      if (status === "same") { best = { status, existingId: existing.id, existingTitle: titleOf(c.section, existing) }; break; }
      if (status === "similar" && best.status === "new") best = { status, existingId: existing.id, existingTitle: titleOf(c.section, existing) };
    }
    out.set(c.key, best);
  }
  return out;
}

/** What is proposed before the person looks: add the new, skip the identical, complete the resembling. */
export function defaultDecisions(matches: ReadonlyMap<string, Match>): Map<string, Decision> {
  return new Map([...matches].map(([key, m]) => [key, m.status === "new" ? "add" : m.status === "same" ? "skip" : "merge"]));
}

/* --------------------------------- merging --------------------------------- */

/** Fills what the existing entry lacks. Never replaces a value, never drops one. */
export function mergeEntry(existing: Item, incoming: Item): Item {
  const out: Item = structuredClone(existing);
  for (const [key, value] of Object.entries(incoming)) {
    if (key === "id") continue;
    const had = out[key];
    if (key === "achievements" && Array.isArray(value) && Array.isArray(had)) {
      const known = new Set((had as { text: string }[]).map((a) => norm(a.text)));
      for (const a of value as { id: string; text: string; tags?: string[] }[]) if (!known.has(norm(a.text))) { had.push(structuredClone(a)); known.add(norm(a.text)); }
    } else if (Array.isArray(value) && Array.isArray(had) && value.every((v) => typeof v === "string")) {
      const known = new Set((had as string[]).map(norm));
      for (const v of value as string[]) if (!known.has(norm(v))) { had.push(v); known.add(norm(v)); }
    } else if (typeof value === "string" && value && typeof had === "string" && !had) {
      out[key] = value;
    }
  }
  return out;
}

/* --------------------------------- applying -------------------------------- */

const SECTIONS: CandidateSection[] = ["experiences", "projects", "education", "courses", "certifications", "activities", "languages", "skills"];

const achievementsOf = (item: Item) => (item.achievements as { id: string; text: string }[] | undefined) ?? [];

/** The id of every item in the Base, nested achievements included: what a profile can include or leave out. */
function allItemIds(base: ProfessionalBase): string[] {
  return SECTIONS.flatMap((s) => itemsOf(base, s).flatMap((i) => [i.id, ...((i.achievements as { id: string }[] | undefined) ?? []).map((a) => a.id)]));
}

const hide = (profile: Profile, ids: Iterable<string>): Profile => {
  const set = new Set(ids);
  return {
    ...profile,
    overrides: [...profile.overrides.filter((o) => !set.has(o.itemId)), ...[...set].map((itemId) => ({ itemId, include: false, textOverride: "" }))],
    updatedAt: Date.now(),
  };
};

export interface ImportResult {
  base: ProfessionalBase;
  profiles: Profile[];
  newProfileId?: string;
  added: number;
  merged: number;
}

export function applyImport(base: ProfessionalBase, profiles: readonly Profile[], draft: ImportDraft, plan: ImportPlan): ImportResult {
  const general = plan.destination.kind === "general";
  // Contact data goes to the Base only when the CV feeds the general profile.
  const next = mergeImport(base, draft, new Set(), {
    replacePersonal: general && plan.replacePersonal, photo: plan.photo, photoAsDefault: plan.photoAsDefault,
    fillHeadlineAndSummary: general,
  });
  const matches = matchCandidates(base, draft.candidates);
  const addedIds: string[] = [];
  const touched = new Set<string>();
  let added = 0, merged = 0;

  for (const c of draft.candidates) {
    const decision = plan.decisions.get(c.key) ?? "skip";
    if (decision === "skip") continue;
    const list = itemsOf(next, c.section);
    const existing = decision === "merge" ? list.find((i) => i.id === matches.get(c.key)?.existingId) : undefined;
    if (existing) {
      const result = mergeEntry(existing, c.value);
      list[list.indexOf(existing)] = result;
      touched.add(existing.id);
      // Achievements this CV brought into an entry that was already there are
      // as new as a new entry: other profiles must not start showing them.
      const before = new Set(achievementsOf(existing).map((a) => a.id));
      const fromCv = new Set(achievementsOf(c.value).map((a) => norm(a.text)));
      for (const a of achievementsOf(result)) {
        if (!before.has(a.id)) addedIds.push(a.id);
        // Also the ones the CV repeats word for word: "only this CV" must keep them.
        if (fromCv.has(norm(a.text))) touched.add(a.id);
      }
      merged++;
    } else {
      list.push(structuredClone(c.value));
      const ids = [c.value.id, ...((c.value.achievements as { id: string }[] | undefined) ?? []).map((a) => a.id)];
      addedIds.push(...ids);
      ids.forEach((i) => touched.add(i));
      added++;
    }
  }

  let out = [...profiles];
  let newProfileId: string | undefined;
  const dest = plan.destination;
  if (dest.kind !== "general") {
    let targetId: string;
    if (dest.kind === "new-profile") {
      const now = Date.now();
      const created = ProfileSchema.parse({
        id: id(), name: dest.name.trim() || "Nuevo perfil", createdAt: now, updatedAt: now,
        rules: { headlineOverride: draft.headline, summaryOverride: draft.summary },
      });
      out.push(created);
      targetId = newProfileId = created.id;
    } else {
      targetId = dest.profileId;
      out = out.map((p) => p.id !== targetId ? p : {
        ...p,
        rules: {
          ...p.rules,
          headlineOverride: p.rules.headlineOverride || draft.headline,
          summaryOverride: p.rules.summaryOverride || draft.summary,
        },
      });
    }
    out = out.map((p) => {
      if (p.id !== targetId) return addedIds.length ? hide(p, addedIds) : p;
      if (dest.kind === "new-profile" && dest.onlyThis) return hide(p, allItemIds(next).filter((i) => !touched.has(i)));
      return p;
    });
  }
  return { base: ProfessionalBaseSchema.parse(next), profiles: out, newProfileId, added, merged };
}
