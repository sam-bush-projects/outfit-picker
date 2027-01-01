/** Tags, matching, order and rest. Pages take the rules from here and keep no copy. */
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

/** A local day as words: "29 December 2026". */
export const showDay = (day: string) =>
  new Date(day).toLocaleDateString("en-GB", { dateStyle: "long", timeZone: "UTC" });

/** Outfits with both tags, in the order given. */
export function pick(outfits: Outfit[], occasion: Occasion, warmth: Warmth): Outfit[] {
  return outfits.filter((o) => o.occasion === occasion && o.warmth === warmth);
}

/** The outfits of one occasion, the last saved first. */
export const newest = (outfits: Outfit[], occasion: Occasion) =>
  outfits.filter((o) => o.occasion === occasion).sort((a, b) => b.id - a.id);

export type Suggestion = { outfit: Outfit; reason: string | null };

const REST_DAYS = 7;

export const labelOf = <T>(options: readonly (readonly [T, string])[], value: T) =>
  options.find(([v]) => v === value)![1];

/** Calendar days between two local days. Both parse as UTC, so a clock change adds nothing. */
const daysSince = (day: string, today: string) =>
  (Date.parse(today) - Date.parse(day)) / 86_400_000;

function woreThis(days: number) {
  if (days <= 0) return "You wore this today";
  return days === 1 ? "You wore this yesterday" : `You wore this ${days} days ago`;
}

/**
 * What to offer, best first: rested matches. With none, rested outfits one warmth
 * step away, then the resting matches. Unworn come first, then worn longest ago.
 */
export function suggest(
  outfits: Outfit[],
  occasion: Occasion,
  warmth: Warmth,
  today: string,
): Suggestion[] {
  const ordered = [...outfits].sort((a, b) => (a.worn ?? "").localeCompare(b.worn ?? ""));
  const rested = (o: Outfit) => o.worn === null || daysSince(o.worn, today) >= REST_DAYS;
  const matches = pick(ordered, occasion, warmth);
  const free = matches.filter(rested);
  if (free.length) return free.map((outfit) => ({ outfit, reason: null }));

  const step = (w: Warmth) => WARMTHS.findIndex(([v]) => v === w);
  const near = ordered.filter(
    (o) => o.occasion === occasion && Math.abs(step(o.warmth) - step(warmth)) === 1 && rested(o),
  );
  const asked = labelOf(WARMTHS, warmth);
  const why = matches.length
    ? `No ${asked} outfit is free today.`
    : `You haven't saved a ${asked} outfit for ${labelOf(OCCASIONS, occasion)} yet.`;
  return [
    ...near.map((outfit) => ({
      outfit,
      reason: `${why} This one is for ${labelOf(WARMTHS, outfit.warmth)}.`,
    })),
    // No match is free here, so every one of them has a worn day.
    ...matches.map((outfit) => ({ outfit, reason: woreThis(daysSince(outfit.worn!, today)) })),
  ];
}
