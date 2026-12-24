/**
 * Proposal validation + deterministic application.
 *
 * validateProposals()  — the anti-fabrication firewall. Prompts alone are
 *   never trusted: any proposal whose "after" text says something the user's
 *   material does not back is discarded or turned into a question for them (see
 *   guard.ts), overstatements are flagged, and forbidden words enforced.
 *
 * applyProposals()     — pure function. Accepted/edited proposals are folded
 *   into the snapshot with no AI involved, so the user reviews exactly what
 *   they will get.
 */
import {
  id, type ChangeProposal, type ProfessionalBase, type ResumeSnapshot, type Profile,
  type SectionId, type SnapshotItem,
} from "../domain/model";
import { lineWeight, type Row } from "../match/matrix";
import { plain } from "../match/words";
import { checkText, guardContext, readAnswers } from "./guard";

export type ItemCatalog = Map<string, { sectionId: SectionId; sectionTitle: string; item: SnapshotItem }>;

/* ------------------------------- validation -------------------------------- */

export interface Discarded {
  description: string;
  why: string;
  /** What to send back to the AI for its one chance to fix it. Absent when wording is not the problem. */
  retry?: { raw: Partial<ChangeProposal>; words: string[] };
}
export interface ValidationResult {
  proposals: ChangeProposal[];
  discarded: Discarded[];
  /** Nothing false found, but some words only the person can vouch for. Never authorised by themselves. */
  confirm: ChangeProposal[];
}

/** The same line, give or take the final full stop, capitals and spacing. */
const sameLine = (a: string, b: string) => {
  const flat = (t: string) => plain(t).replace(/\s+/g, " ").replace(/[.\s]+$/, "").trim();
  return flat(a) === flat(b);
};

/** Whole words only: forbidding "Java" must not drop "JavaScript". */
const usesWord = (text: string, word: string) =>
  new RegExp(`(?<![\\p{L}\\p{N}])${word.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\p{L}\\p{N}+#])`, "u").test(text.toLowerCase());

const REWRITES = new Set(["rewrite-item", "trim-item"]);

export function validateProposals(
  raw: unknown[],
  base: ProfessionalBase,
  profile: Profile,
  catalog?: ItemCatalog,
  userAnswers = "",
  rows?: Row[],
): ValidationResult {
  const ctx = guardContext(base, profile, readAnswers(userAnswers), rows);
  const forbidden = profile.rules.forbiddenWords.filter((w) => w.trim());
  const passed: ChangeProposal[] = [];
  const confirm: ChangeProposal[] = [];
  const discarded: Discarded[] = [];

  for (const item of raw) {
    const p = item as Partial<ChangeProposal>;
    if (!p || !p.kind || !p.description || !p.section) continue;

    const proposal: ChangeProposal = {
      id: id(),
      kind: p.kind,
      section: p.section,
      itemId: p.itemId ?? "",
      description: p.description,
      reason: p.reason ?? "",
      before: p.before ?? "",
      after: p.after ?? "",
      orderedList: p.orderedList ?? [],
      warnings: [],
      status: "pending",
      ...(p.answers?.length ? { answers: p.answers } : {}),
    };

    const bad = forbidden.find((w) => usesWord(proposal.after, w));
    if (bad) {
      discarded.push({ description: proposal.description, why: `Contiene la palabra prohibida "${bad}".`, retry: { raw: p, words: [bad] } });
      continue;
    }
    if (proposal.kind === "include-item" && !catalog?.has(proposal.itemId)) {
      discarded.push({ description: proposal.description, why: "Referencia un ítem que no existe en tu experiencia." });
      continue;
    }
    const target = catalog?.get(proposal.itemId)?.item;
    if (REWRITES.has(proposal.kind) && target) {
      // Without a destination a rewrite used to replace the whole description.
      const lines = [...target.bullets, target.body].filter(Boolean);
      const found = proposal.before ? lines.find((l) => sameLine(l, proposal.before)) : lines.length === 1 ? lines[0] : undefined;
      if (found === undefined && lines.length) {
        discarded.push({ description: proposal.description, why: proposal.before
          ? "El texto que dice reemplazar no coincide con tu CV."
          : "No dice qué texto tuyo reemplaza." });
        continue;
      }
      proposal.before = found ?? "";
      if (proposal.kind === "rewrite-item" && !proposal.after.trim()) {
        discarded.push({ description: proposal.description, why: "Borraba una línea sin decirlo." });
        continue;
      }
    }
    if (proposal.after) {
      const check = checkText(proposal.after, ctx, REWRITES.has(proposal.kind) ? proposal.itemId : "", REWRITES.has(proposal.kind) ? proposal.before : "");
      if (check.blocked.length) {
        discarded.push({
          description: proposal.description,
          why: `Introduce "${check.blocked.join('", "')}", que no existe en tu experiencia.`,
          retry: { raw: p, words: check.blocked },
        });
        continue;
      }
      proposal.warnings = check.warnings;
      if (check.confirm.length) {
        confirm.push({ ...proposal, confirm: check.confirm, status: "needs-confirmation" });
        continue;
      }
    }
    passed.push(proposal);
  }

  // The limit keeps what answers the posting best, not what the AI wrote first.
  const impact = (p: ChangeProposal) => {
    if (!rows?.length) return p.kind.startsWith("reorder") ? 0 : 1;
    const text = p.kind === "include-item" ? JSON.stringify(catalog?.get(p.itemId)?.item ?? "") : p.after;
    return lineWeight(text, rows) + (p.kind === "rewrite-summary" ? 1 : 0);
  };
  const keep = new Set([...passed, ...confirm].map((p, i) => ({ p, i, w: impact(p) }))
    .sort((a, b) => b.w - a.w || a.i - b.i).slice(0, profile.rules.maxAutoChanges).map((x) => x.p));
  return { proposals: passed.filter((p) => keep.has(p)), confirm: confirm.filter((p) => keep.has(p)), discarded };
}

/**
 * What a "yes, that's right" leaves in the Base, tied to the person's own line.
 * Rewriting or deleting that line later takes the confirmation with it.
 */
export function withConfirmed(base: ProfessionalBase, p: ChangeProposal, at = Date.now()): ProfessionalBase {
  const known = base.equivalences ?? [];
  const added = (p.confirm ?? [])
    .filter((c) => !known.some((k) => plain(k.term) === plain(c.term) && k.source === c.source))
    .map((c) => ({ id: id(), term: c.term, source: c.source, at }));
  return added.length ? { ...base, equivalences: [...known, ...added] } : base;
}

/* --------------------------------- risk ------------------------------------ */

/**
 * How much a change can alter the *meaning* of the résumé.
 *
 * Classified from the kind of change, never from a confidence value the
 * model reports about itself: a model can be entirely confident about a
 * fabrication, so self-assessment is not a safety signal.
 *
 * Reordering moves existing content around and cannot introduce, remove or
 * reword a single claim — reviewing it one card at a time is busywork.
 * Everything that touches wording or inclusion stays a deliberate decision.
 */
export type ProposalRisk = "low" | "normal";

export function proposalRisk(kind: ChangeProposal["kind"]): ProposalRisk {
  // Exactly these and nothing else: they move the person's own lines. A trim is
  // not here on purpose, since it can drop the only proof of something.
  return kind.startsWith("reorder-") ? "low" : "normal";
}

/**
 * Pre-accept low-risk proposals so the user only spends attention on
 * changes that alter meaning. They remain visible and revertible with one
 * tap — nothing reaches an exported file without having been shown.
 *
 * `reviewAll` (a user setting) turns this off entirely for people who
 * prefer to approve every single change by hand.
 */
export function withAutoAcceptance(
  proposals: ChangeProposal[],
  reviewAll: boolean,
): ChangeProposal[] {
  if (reviewAll) return proposals;
  return proposals.map((p) =>
    proposalRisk(p.kind) === "low" && p.status === "pending"
      ? { ...p, status: "accepted" as const }
      : p,
  );
}

/**
 * What the review screen gets: the device's own changes and the AI's, then the
 * ones that need the person's word. Those wait whatever the settings say.
 */
export function forReview(found: ValidationResult, reviewAll: boolean) {
  return {
    proposals: [...withAutoAcceptance(found.proposals, reviewAll), ...found.confirm],
    discarded: found.discarded.map(({ description, why }) => ({ description, why })),
  };
}

/* ------------------------------- application ------------------------------- */

export function applyProposals(
  snapshot: ResumeSnapshot,
  proposals: ChangeProposal[],
  catalog?: ItemCatalog,
): ResumeSnapshot {
  const next: ResumeSnapshot = structuredClone(snapshot);
  // Order first, then additions, then wording: a reworded or added line keeps its place.
  const turn = (p: ChangeProposal) => (p.kind.startsWith("reorder-") ? 0 : p.kind.startsWith("include-") ? 1 : 2);
  const active = proposals.filter((p) => p.status === "accepted" || p.status === "edited").sort((a, b) => turn(a) - turn(b));

  for (const p of active) {
    const section = next.sections.find((s) => s.sectionId === p.section);
    switch (p.kind) {
      case "rewrite-summary": {
        const s = next.sections.find((x) => x.sectionId === "summary");
        if (s?.items[0]) s.items[0].body = p.after;
        break;
      }
      case "rewrite-item":
      case "trim-item": {
        if (!section) break;
        const item = section.items.find((i) => i.id === p.itemId);
        if (!item) break;
        if (p.before && item.bullets.includes(p.before)) {
          item.bullets = item.bullets.map((b) => (b === p.before ? p.after : b)).filter(Boolean);
        } else if (!p.before || p.before === item.body) {
          item.body = p.after;
        }
        break;
      }
      case "set-headline": {
        next.headline = p.after;
        break;
      }
      case "reorder-bullets": {
        const item = section?.items.find((i) => i.id === p.itemId);
        if (!item) break;
        const listed = p.orderedList.filter((b) => item.bullets.includes(b));
        item.bullets = [...listed, ...item.bullets.filter((b) => !listed.includes(b))];
        break;
      }
      case "reorder-items": {
        if (!section) break;
        const listed = p.orderedList.flatMap((x) => section.items.filter((i) => i.id === x));
        section.items = [...listed, ...section.items.filter((i) => !listed.includes(i))];
        break;
      }
      case "include-bullet": {
        // It is offered because it answers the posting, so it goes first.
        const item = section?.items.find((i) => i.id === p.itemId);
        if (item && p.after && !item.bullets.includes(p.after)) item.bullets.unshift(p.after);
        break;
      }
      case "include-skill": {
        const s = next.sections.find((x) => x.sectionId === "skills");
        if (s && p.after && !s.inline.some((x) => x.toLowerCase() === p.after.toLowerCase())) s.inline.unshift(p.after);
        break;
      }
      case "reorder-skills": {
        const s = next.sections.find((x) => x.sectionId === "skills");
        if (!s || !p.orderedList.length) break;
        const existing = new Set(s.inline.map((x) => x.toLowerCase()));
        const reordered = p.orderedList.filter((x) => existing.has(x.toLowerCase()));
        const leftovers = s.inline.filter((x) => !reordered.some((r) => r.toLowerCase() === x.toLowerCase()));
        s.inline = [...reordered, ...leftovers];
        break;
      }
      case "reorder-sections": {
        if (!p.orderedList.length) break;
        const byTitle = new Map(next.sections.map((s) => [s.title.toLowerCase(), s]));
        const byId = new Map(next.sections.map((s) => [s.sectionId as string, s]));
        const picked = p.orderedList
          .map((k) => byId.get(k) ?? byTitle.get(k.toLowerCase()))
          .filter((s): s is NonNullable<typeof s> => Boolean(s));
        const rest = next.sections.filter((s) => !picked.includes(s));
        next.sections = [...picked, ...rest];
        break;
      }
      case "exclude-item": {
        if (!section) break;
        section.items = section.items.filter((i) => i.id !== p.itemId);
        break;
      }
      case "include-item": {
        const entry = catalog?.get(p.itemId);
        if (!entry) break;
        let target = next.sections.find((s) => s.sectionId === entry.sectionId);
        if (!target) {
          target = { sectionId: entry.sectionId, title: entry.sectionTitle, items: [], inline: [] };
          next.sections.push(target);
        }
        if (!target.items.some((i) => i.id === p.itemId)) {
          target.items.push(structuredClone(entry.item));
        }
        break;
      }
    }
  }
  return next;
}
