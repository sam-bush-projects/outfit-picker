/** Tags and matching. Pages take the rules from here and keep no copy. */
export const OCCASIONS = [
  ["work", "Work"],
  ["casual", "Casual"],
  ["going-out", "Going out"],
  ["exercise", "Exercise"],
] as const;
export const WARMTHS = [
  ["warm", "Warm"],
  ["mild", "Mild"],
  ["cold", "Cold"],
] as const;

export type Occasion = (typeof OCCASIONS)[number][0];
export type Warmth = (typeof WARMTHS)[number][0];
export type Photo = { bytes: ArrayBuffer; type: string };
export type Outfit = {
  id: number;
  photo: Photo;
  occasion: Occasion;
  warmth: Warmth;
  /** Local day last worn, `YYYY-MM-DD`. */
  worn: string | null;
};

/** The calendar day where the phone is, not in UTC. */
export function localDay(now: Date): string {
  const two = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
}

/** Outfits with both tags, in the order given. */
export function pick(outfits: Outfit[], occasion: Occasion, warmth: Warmth): Outfit[] {
  return outfits.filter((o) => o.occasion === occasion && o.warmth === warmth);
}
