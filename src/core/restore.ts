/**
 * Restore points: a copy of the Base and the profiles, kept before anything
 * that rewrites them (importing a CV, replacing the photo, going back).
 * A person who tries a CV to see what happens must be able to undo it.
 */
import type { RestorePoint } from "./domain/model";

/** Enough to undo a bad afternoon; each one holds a full Base, so not unlimited. */
export const MAX_POINTS = 8;

/** Newest first, capped. */
export function withPoint(points: readonly RestorePoint[], point: RestorePoint, max = MAX_POINTS): RestorePoint[] {
  return [point, ...points.filter((p) => p.id !== point.id)].slice(0, max);
}
