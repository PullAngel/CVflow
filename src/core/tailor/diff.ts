/** Minimal LCS line diff for comparing résumé versions. Dependency-free. */
export interface DiffLine {
  type: "same" | "added" | "removed";
  text: string;
}

export function diffLines(a: string, b: string): DiffLine[] {
  const A = a.split("\n");
  const B = b.split("\n");
  const m = A.length, n = B.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      dp[i][j] = A[i] === B[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }
  const out: DiffLine[] = [];
  let i = 0, j = 0;
  while (i < m && j < n) {
    if (A[i] === B[j]) { out.push({ type: "same", text: A[i] }); i++; j++; }
    else if (dp[i + 1][j] >= dp[i][j + 1]) { out.push({ type: "removed", text: A[i] }); i++; }
    else { out.push({ type: "added", text: B[j] }); j++; }
  }
  while (i < m) out.push({ type: "removed", text: A[i++] });
  while (j < n) out.push({ type: "added", text: B[j++] });
  return out;
}

/* ------------------------------- word level -------------------------------- */

export interface DiffToken {
  type: "same" | "added" | "removed";
  text: string;
}

/**
 * Split into words while keeping the whitespace attached, so rebuilding the
 * string from the tokens reproduces the original exactly — spacing included.
 */
/**
 * Split into words and whitespace as separate tokens, so a word that only
 * moved position (its trailing space changed, e.g. from end-of-sentence to
 * mid-sentence) still compares equal to itself.
 *
 * The earlier version glued each word to its trailing whitespace
 * (`"Postman"` at the end of a sentence vs `"Postman "` once more text
 * follows it are different strings), which made an unrelated word show up
 * as removed-and-re-added. Splitting whitespace into its own tokens fixes
 * that: the word matches, and only the whitespace token — invisible to the
 * reader either way — differs when it does at all.
 */
function tokenize(text: string): string[] {
  return text.split(/(\s+)/).filter((t) => t.length > 0);
}

/**
 * Word-level diff for reviewing a single rewrite proposal.
 *
 * `diffLines` is right for comparing two whole résumé versions, but for one
 * rewritten sentence it shows the entire line as removed and then added
 * again, forcing the user to re-read identical text twice to spot what
 * actually changed. At word granularity only the real change is
 * highlighted, which is what makes a proposal reviewable at a glance.
 */
export function diffWords(before: string, after: string): DiffToken[] {
  const A = tokenize(before);
  const B = tokenize(after);
  const m = A.length, n = B.length;

  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0));
  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      dp[i][j] = A[i] === B[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }

  const out: DiffToken[] = [];
  /** Merge consecutive tokens of the same type into one span. */
  const push = (type: DiffToken["type"], text: string) => {
    const last = out[out.length - 1];
    if (last && last.type === type) last.text += text;
    else out.push({ type, text });
  };

  let i = 0, j = 0;
  while (i < m && j < n) {
    if (A[i] === B[j]) { push("same", A[i]); i++; j++; }
    else if (dp[i + 1][j] >= dp[i][j + 1]) { push("removed", A[i]); i++; }
    else { push("added", B[j]); j++; }
  }
  while (i < m) push("removed", A[i++]);
  while (j < n) push("added", B[j++]);
  return out;
}
