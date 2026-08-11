/**
 * Proposal validation + deterministic application.
 *
 * validateProposals()  — the anti-fabrication firewall. Prompts alone are
 *   never trusted: any proposal whose "after" text introduces a technology
 *   or skill that does not exist in the Professional Base is discarded, and
 *   forbidden words are enforced locally.
 *
 * applyProposals()     — pure function. Accepted/edited proposals are folded
 *   into the snapshot with no AI involved, so the user reviews exactly what
 *   they will get.
 */
import {
  id, type ChangeProposal, type ProfessionalBase, type ResumeSnapshot, type Profile,
  type SectionId, type SnapshotItem,
} from "../domain/model";

export type ItemCatalog = Map<string, { sectionId: SectionId; sectionTitle: string; item: SnapshotItem }>;

/* ------------------------------- validation -------------------------------- */

/** Known tech-ish vocabulary extracted from the base (lowercased). */
function baseVocabulary(base: ProfessionalBase): Set<string> {
  const v = new Set<string>();
  // Trim BEFORE testing for emptiness: a skill named "   " is truthy but
  // normalises to "", and an empty string is a substring of every token, so
  // one blank entry anywhere in the base silently disabled the whole
  // fabrication check below.
  const add = (s: string) => {
    const t = s?.toLowerCase().trim();
    if (t) v.add(t);
  };
  base.skills.forEach((s) => add(s.name));
  base.experiences.forEach((e) => e.technologies.forEach(add));
  base.projects.forEach((p) => p.technologies.forEach(add));
  base.certifications.forEach((c) => add(c.name));
  base.courses.forEach((c) => add(c.name));
  return v;
}

/**
 * A conservative fabrication check: tokens that look like technology names
 * (capitalised, dotted, or acronym-like) appearing in `after` must already
 * exist somewhere in the base or in the `before` text.
 */
function looksFabricated(after: string, before: string, vocab: Set<string>): string | null {
  const techLike = after.match(/\b(?:[A-Z][A-Za-z0-9+#.]{1,24}|[A-Z]{2,10})\b/g) ?? [];
  const beforeLower = before.toLowerCase();
  const terms = [...vocab];
  for (const token of techLike) {
    const t = token.toLowerCase();
    if (t.length < 3) continue;
    if (beforeLower.includes(t)) continue;
    if (vocab.has(t)) continue;
    // Partial matches only for terms long enough to be meaningful: a
    // two-letter skill like "Go" would otherwise wave through "Google",
    // "Django" and "MongoDB" as if they were in the base.
    if (terms.some((v) => v.length >= 3 && (v.includes(t) || t.includes(v)))) continue;
    // Common non-tech words in both languages are ignored.
    if (/^(the|and|for|with|una|los|las|del|con|para|profesional|experiencia|equipo|empresa)$/i.test(t)) continue;
    if (/^[A-Z][a-z]+$/.test(token)) continue; // ordinary capitalised word (sentence start, etc.)
    return token;
  }
  return null;
}

export interface ValidationResult {
  proposals: ChangeProposal[];
  discarded: { description: string; why: string }[];
}

export function validateProposals(
  raw: unknown[],
  base: ProfessionalBase,
  profile: Profile,
  catalog?: ItemCatalog,
): ValidationResult {
  const vocab = baseVocabulary(base);
  const forbidden = profile.rules.forbiddenWords.map((w) => w.toLowerCase());
  const proposals: ChangeProposal[] = [];
  const discarded: ValidationResult["discarded"] = [];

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
      status: "pending",
    };

    const bad = forbidden.find((w) => proposal.after.toLowerCase().includes(w));
    if (bad) {
      discarded.push({ description: proposal.description, why: `Contiene la palabra prohibida "${bad}".` });
      continue;
    }
    if (proposal.kind === "include-item" && !catalog?.has(proposal.itemId)) {
      discarded.push({ description: proposal.description, why: "Referencia un ítem que no existe en tu base profesional." });
      continue;
    }
    if (proposal.after) {
      const fab = looksFabricated(proposal.after, proposal.before, vocab);
      if (fab) {
        discarded.push({ description: proposal.description, why: `Introduce "${fab}", que no existe en tu base profesional.` });
        continue;
      }
    }
    proposals.push(proposal);
    if (proposals.length >= profile.rules.maxAutoChanges) break;
  }
  return { proposals, discarded };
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
  return kind === "reorder-skills" || kind === "reorder-sections" ? "low" : "normal";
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

/* ------------------------------- application ------------------------------- */

export function applyProposals(
  snapshot: ResumeSnapshot,
  proposals: ChangeProposal[],
  catalog?: ItemCatalog,
): ResumeSnapshot {
  const next: ResumeSnapshot = structuredClone(snapshot);
  const active = proposals.filter((p) => p.status === "accepted" || p.status === "edited");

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
        } else {
          item.body = p.after;
        }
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
