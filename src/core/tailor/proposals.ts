/**
 * Proposal validation + deterministic application.
 *
 * validateProposals()  — the anti-fabrication firewall. Prompts alone are
 *   never trusted: any proposal whose "after" text introduces a technology,
 *   name or figure the user's material does not back is discarded (see
 *   evidence.ts), overstatements are flagged, and forbidden words enforced.
 *
 * applyProposals()     — pure function. Accepted/edited proposals are folded
 *   into the snapshot with no AI involved, so the user reviews exactly what
 *   they will get.
 */
import {
  id, type ChangeProposal, type ProfessionalBase, type ResumeSnapshot, type Profile,
  type SectionId, type SnapshotItem,
} from "../domain/model";
import { buildEvidence, inflationWords, unsupportedTerms } from "./evidence";

export type ItemCatalog = Map<string, { sectionId: SectionId; sectionTitle: string; item: SnapshotItem }>;

/* ------------------------------- validation -------------------------------- */

export interface ValidationResult {
  proposals: ChangeProposal[];
  discarded: { description: string; why: string }[];
}

export function validateProposals(
  raw: unknown[],
  base: ProfessionalBase,
  profile: Profile,
  catalog?: ItemCatalog,
  userAnswers = "",
): ValidationResult {
  // Only the answers count, not the questions: "¿Usas Docker?" is the AI
  // talking, "R: sí, Docker" is the user.
  const answers = userAnswers
    .split("\n")
    .filter((line) => line.startsWith("R:") && !line.includes("(sin respuesta)"));
  const evidence = buildEvidence(base, [
    ...answers,
    profile.rules.headlineOverride,
    profile.rules.summaryOverride,
    ...profile.overrides.map((o) => o.textOverride),
  ]);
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
      warnings: [],
      status: "pending",
    };

    const bad = forbidden.find((w) => proposal.after.toLowerCase().includes(w));
    if (bad) {
      discarded.push({ description: proposal.description, why: `Contiene la palabra prohibida "${bad}".` });
      continue;
    }
    if (proposal.kind === "include-item" && !catalog?.has(proposal.itemId)) {
      discarded.push({ description: proposal.description, why: "Referencia un ítem que no existe en tu experiencia." });
      continue;
    }
    const target = catalog?.get(proposal.itemId)?.item;
    if (
      (proposal.kind === "rewrite-item" || proposal.kind === "trim-item") &&
      proposal.before && target &&
      proposal.before !== target.body && !target.bullets.includes(proposal.before)
    ) {
      discarded.push({ description: proposal.description, why: "El texto que dice reemplazar no coincide con tu CV." });
      continue;
    }
    if (proposal.after) {
      const unknown = unsupportedTerms(proposal.after, evidence);
      if (unknown.length) {
        discarded.push({
          description: proposal.description,
          why: `Introduce "${unknown.join('", "')}", que no existe en tu experiencia.`,
        });
        continue;
      }
      proposal.warnings = inflationWords(proposal.after, evidence);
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
        } else if (!p.before || p.before === item.body) {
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
