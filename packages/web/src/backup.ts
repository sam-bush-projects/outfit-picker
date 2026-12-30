/** The backup file: one line of JSON, a newline, then the photos' bytes in the same order. */
import { OCCASIONS, WARMTHS, type Outfit } from "./pick.js";

export type Saved = Omit<Outfit, "id">;

/** Its message is the sentence shown. */
export class BackupError extends Error {}

const START = '{"format":"outfit-picker"'; // `format` is always first.
const OTHER = "This isn't an Outfit Picker backup";
const DAMAGED = "This backup is damaged";
const NEWER = "This backup needs a newer version of the app";

export function encodeBackup(outfits: Outfit[]): Blob {
  const entries = outfits.map(({ occasion, warmth, worn, photo }) => {
    return { occasion, warmth, worn, type: photo.type, size: photo.bytes.byteLength };
  });
  const header = { format: "outfit-picker", version: 1, outfits: entries };
  const photos = outfits.map((o) => o.photo.bytes);
  return new Blob([`${JSON.stringify(header)}\n`, ...photos]);
}

export const isDay = (day: unknown): day is string =>
  typeof day === "string" &&
  /^\d{4}-\d{2}-\d{2}$/.test(day) &&
  !!new Date(day).toJSON()?.startsWith(day);

const known = (options: readonly (readonly [string, string])[], value: unknown) =>
  options.some(([v]) => v === value);

function parse(line: string) {
  try {
    return JSON.parse(line);
  } catch {
    throw new BackupError(DAMAGED);
  }
}

/** The whole file is checked before anything is returned. */
export async function decodeBackup(file: Blob): Promise<Saved[]> {
  // Only the start is read first, so a large video is never loaded.
  if ((await file.slice(0, START.length).text()) !== START) throw new BackupError(OTHER);
  const buffer = await file.arrayBuffer();
  const end = new Uint8Array(buffer).indexOf(10);
  if (end < 0) throw new BackupError(DAMAGED);
  const header = parse(new TextDecoder().decode(buffer.slice(0, end)));
  if (typeof header.version === "number" && header.version > 1) throw new BackupError(NEWER);
  if (header.version !== 1 || !Array.isArray(header.outfits)) throw new BackupError(DAMAGED);
  let at = end + 1;
  const outfits = header.outfits.map((entry: unknown): Saved => {
    const { occasion, warmth, worn, type, size } = Object(entry);
    if (
      !known(OCCASIONS, occasion) ||
      !known(WARMTHS, warmth) ||
      !(worn === null || isDay(worn)) ||
      !(typeof type === "string" && type.startsWith("image/")) ||
      !(Number.isInteger(size) && size >= 0)
    )
      throw new BackupError(DAMAGED);
    const photo = { bytes: buffer.slice(at, (at += size)), type };
    return { photo, occasion, warmth, worn };
  });
  if (at !== buffer.byteLength) throw new BackupError(DAMAGED);
  return outfits;
}

function sameBytes(a: ArrayBuffer, b: ArrayBuffer) {
  if (a.byteLength !== b.byteLength) return false;
  const other = new Uint8Array(b);
  return new Uint8Array(a).every((byte, i) => byte === other[i]);
}

/** Those whose photo isn't on the phone. They are never compared with each other. */
export const missing = (saved: Saved[], here: Outfit[]) =>
  saved.filter(({ photo }) => !here.some((o) => sameBytes(o.photo.bytes, photo.bytes)));

/** How many outfits to remind of: those whose id isn't in a backup, once there are 5. Else 0. */
export function toRemind(outfits: { id: number }[], backedUp: number[]) {
  const safe = new Set(backedUp);
  const count = outfits.filter(({ id }) => !safe.has(id)).length;
  return count >= 5 ? count : 0;
}
