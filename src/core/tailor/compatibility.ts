/**
 * Compatibility between a posting and the user's base.
 *
 * Computed locally from the analysis the AI already returned — no extra
 * call, no extra quota, no waiting. Shown before the user starts reviewing
 * proposals so a poor fit can be abandoned early instead of after ten
 * minutes of editing.
 *
 * The number is deliberately modest in its claims: it measures how much of
 * what the posting asks for is backed by the base. It does not predict
 * whether the user will get the job, and the wording in the UI must not
 * imply that it does.
 */
export interface Compatibility {
  /** 0–100. */
  score: number;
  level: "high" | "medium" | "low";
  matched: number;
  missing: number;
}

export function compatibility(analysis: { matched: string[]; missing: string[] }): Compatibility {
  const matched = analysis.matched.length;
  const missing = analysis.missing.length;
  const total = matched + missing;

  // No detected requirements at all: claiming 0% would be a lie about the
  // candidate rather than a statement about a thin posting.
  const score = total === 0 ? 0 : Math.round((matched / total) * 100);
  return {
    score,
    level: score >= 70 ? "high" : score >= 40 ? "medium" : "low",
    matched,
    missing,
  };
}

/** Whether a score is meaningful enough to show. */
export const hasCompatibility = (a: { matched: string[]; missing: string[] }): boolean =>
  a.matched.length + a.missing.length > 0;
