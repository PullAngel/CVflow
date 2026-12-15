/**
 * The profile photo. It lives in the Base as a small JPEG data URL, goes only
 * into the CV file the person exports, and never into a prompt.
 */
/** Side of the stored square, in pixels: sharp at 3 cm in print, light enough to repeat in every version. */
export const PHOTO_SIDE = 320;
/** A stored photo longer than this is refused: it is copied into every saved version and into the account backup. */
const MAX_CHARS = 120_000;

const DATA_IMAGE = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;

export function isPhoto(value: unknown): value is string {
  return typeof value === "string" && value.length <= MAX_CHARS && DATA_IMAGE.test(value);
}

/** Largest square inside the picture, leaning a little to the top, where faces are. */
export function fitSquare(width: number, height: number): { sx: number; sy: number; side: number } {
  const side = Math.min(width, height);
  return { sx: Math.round((width - side) / 2), sy: Math.round((height - side) * 0.25), side };
}

export interface ImageCandidate { width: number; height: number; page: number }

/**
 * Which picture inside a CV file is the person's photo: on the first page,
 * big enough not to be a logo, roughly portrait or square (not a banner),
 * and the largest of those.
 */
export function pickPhotoCandidate<T extends ImageCandidate>(images: T[]): T | undefined {
  return images
    .filter((i) => i.page === 1 && Math.min(i.width, i.height) >= 64 && i.width / i.height >= 0.6 && i.width / i.height <= 1.5)
    .sort((a, b) => b.width * b.height - a.width * a.height)[0];
}
