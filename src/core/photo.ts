import { id, type BankPhoto, type PersonalInfo, type Profile } from "./domain/model";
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

/* --------------------------------- The bank -------------------------------- */

/** Stable id for a photo that predates the bank: the same picture always gets the same one. */
function legacyId(data: string): string {
  let h = 0;
  for (let i = 0; i < data.length; i += 7) h = (h * 31 + data.charCodeAt(i)) | 0;
  return `foto-${data.length}-${(h >>> 0).toString(36)}`;
}

/** Every saved photo. A photo set before the bank existed counts as the first one. */
export function photoBank(personal: Pick<PersonalInfo, "photo" | "photos">): BankPhoto[] {
  const saved = personal.photos.filter((p) => isPhoto(p.data));
  if (isPhoto(personal.photo) && !saved.some((p) => p.data === personal.photo)) {
    return [{ id: legacyId(personal.photo), data: personal.photo, name: "Mi foto", createdAt: 0 }, ...saved];
  }
  return saved;
}

/** Saves a photo without touching the others. The first one saved becomes the default. */
export function addPhoto(personal: PersonalInfo, data: string, name: string): PersonalInfo {
  if (!isPhoto(data)) throw new Error("Esa imagen no se puede guardar como foto.");
  const bank = photoBank(personal);
  if (bank.some((p) => p.data === data)) return { ...personal, photos: bank };
  const photos = [...bank, { id: id(), data, name: name.trim(), createdAt: Date.now() }];
  return { ...personal, photos, photo: isPhoto(personal.photo) ? personal.photo : data };
}

export function renamePhoto(personal: PersonalInfo, photoId: string, name: string): PersonalInfo {
  return { ...personal, photos: photoBank(personal).map((p) => (p.id === photoId ? { ...p, name } : p)) };
}

export function setDefaultPhoto(personal: PersonalInfo, photoId: string): PersonalInfo {
  const chosen = photoBank(personal).find((p) => p.id === photoId);
  return chosen ? { ...personal, photos: photoBank(personal), photo: chosen.data } : personal;
}

/** Removes one. If it was the default, another saved photo takes its place; the last one leaves none. */
export function removePhoto(personal: PersonalInfo, photoId: string): PersonalInfo {
  const bank = photoBank(personal);
  const gone = bank.find((p) => p.id === photoId);
  const photos = bank.filter((p) => p.id !== photoId);
  const photo = gone && gone.data === personal.photo ? photos[0]?.data ?? "" : personal.photo;
  return { ...personal, photos, photo };
}

/** The photo a profile's CV carries: its own pick if still saved, else the default. */
export function photoFor(personal: PersonalInfo, profile: Pick<Profile, "photoId">): string {
  const picked = profile.photoId ? photoBank(personal).find((p) => p.id === profile.photoId) : undefined;
  return picked?.data ?? personal.photo;
}

/**
 * The square cut out of a picture. `zoom` ≥ 1 narrows it; `x` and `y` (0 to 1)
 * slide it across the room left, so dragging can never leave the picture.
 */
export function cropSquare(o: { width: number; height: number; zoom: number; x: number; y: number }): { sx: number; sy: number; side: number } {
  const clamp = (v: number) => Math.min(1, Math.max(0, v));
  const side = Math.max(1, Math.floor(Math.min(o.width, o.height) / Math.max(1, o.zoom)));
  return { sx: Math.round((o.width - side) * clamp(o.x)), sy: Math.round((o.height - side) * clamp(o.y)), side };
}
