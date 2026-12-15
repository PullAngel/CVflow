/**
 * What the back arrow does.
 *
 * The app keeps its place in memory (a tab, and a step inside Adaptar), not in
 * the browser's history, so the system back gesture has nowhere to go and
 * leaves the page. This decides what the on-screen arrow does instead:
 * a step back inside an application, else the screen the person came from,
 * else nothing (and the arrow is hidden).
 */
import type { TailorStep } from "./domain/model";

export type Tab = "tailor" | "search" | "base" | "profiles" | "history" | "settings";

export type BackTarget =
  | { kind: "step"; step: TailorStep }
  | { kind: "tab"; tab: Tab; trail: Tab[] };

const TRAIL_LIMIT = 20;

export function backTarget(input: {
  tab: Tab; trail: Tab[]; step: TailorStep; hasProposals: boolean;
}): BackTarget | null {
  const { tab, trail, step, hasProposals } = input;
  if (tab === "tailor" && step !== "input") {
    if (step === "export") return { kind: "step", step: "edit" };
    if (step === "edit") return { kind: "step", step: hasProposals ? "review" : "input" };
    return { kind: "step", step: "input" };
  }
  if (trail.length === 0) return null;
  return { kind: "tab", tab: trail[trail.length - 1], trail: trail.slice(0, -1) };
}

/** Remember the screen being left; a repeat of the last one is not a new place. */
export function pushTrail(trail: Tab[], leaving: Tab): Tab[] {
  if (trail[trail.length - 1] === leaving) return trail;
  return [...trail, leaving].slice(-TRAIL_LIMIT);
}

/* ------------------------- Four tabs, each with sub-tabs ------------------- */

export type GroupId = "perfil" | "adaptar" | "historial" | "ajustes";
export interface TabGroup { id: GroupId; label: string; icon: Tab; tabs: { tab: Tab; label: string }[] }

export const GROUPS: TabGroup[] = [
  { id: "perfil", label: "Mi perfil", icon: "base", tabs: [{ tab: "base", label: "Mis datos" }, { tab: "profiles", label: "Perfiles y CV" }] },
  { id: "adaptar", label: "Adaptar", icon: "tailor", tabs: [{ tab: "tailor", label: "Una oferta" }, { tab: "search", label: "Buscar ofertas" }] },
  { id: "historial", label: "Historial", icon: "history", tabs: [{ tab: "history", label: "Postulaciones y versiones" }] },
  { id: "ajustes", label: "Ajustes", icon: "settings", tabs: [{ tab: "settings", label: "Ajustes" }] },
];

export const groupOf = (tab: Tab): TabGroup => GROUPS.find((g) => g.tabs.some((t) => t.tab === tab)) ?? GROUPS[1];

/** The sub-tabs worth showing: Buscar only when the engine can search the web. */
export const subTabs = (group: TabGroup, canSearch: boolean) =>
  group.tabs.filter((t) => t.tab !== "search" || canSearch);

/** Where tapping a main tab goes: the sub-tab last used there, else its first. */
export function groupTarget(group: TabGroup, last: Partial<Record<GroupId, Tab>>, canSearch: boolean): Tab {
  const remembered = last[group.id];
  const visible = subTabs(group, canSearch);
  return visible.find((t) => t.tab === remembered)?.tab ?? visible[0].tab;
}
