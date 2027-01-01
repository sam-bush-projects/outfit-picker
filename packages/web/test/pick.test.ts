import { afterEach, describe, expect, it, vi } from "vitest";
import { localDay, pick, suggest, type Occasion, type Outfit, type Warmth } from "../src/pick.js";

const outfit = (
  id: number,
  occasion: Occasion,
  warmth: Warmth,
  worn: string | null = null,
): Outfit => {
  const photo = { bytes: new ArrayBuffer(1), type: "image/jpeg" };
  return { id, photo, occasion, warmth, worn };
};

/** Each suggestion for work, as `[id, reason]`. */
const asked = (outfits: Outfit[], warmth: Warmth, today: string) =>
  suggest(outfits, "work", warmth, today).map((s) => [s.outfit.id, s.reason]);

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("first-outfit", () => {
  it("AC-3: only the outfit matching both the occasion and the warmth is suggested", () => {
    const match = outfit(1, "work", "cold");
    const outfits = [match, outfit(2, "work", "warm"), outfit(3, "casual", "cold")];
    expect(pick(outfits, "work", "cold")).toEqual([match]);
  });

  it.each([
    ["UTC", "2027-03-01", "2027-03-07", "2027-03-08"],
    ["America/New_York", "2027-03-10", "2027-03-16", "2027-03-17"],
    ["Europe/Berlin", "2027-03-25", "2027-03-31", "2027-04-01"],
  ])(
    "AC-6: a worn outfit rests for 7 calendar days (%s, worn %s)",
    (zone, worn, sixth, seventh) => {
      vi.stubEnv("TZ", zone);
      const outfits = [outfit(1, "work", "cold", worn), outfit(2, "work", "cold")];
      expect(asked(outfits, "cold", sixth)).toEqual([[2, null]]);
      expect(asked(outfits, "cold", seventh)).toEqual([
        [2, null],
        [1, null],
      ]);
    },
  );

  it("AC-6: unworn outfits come first in saved order, then the one worn longest ago", () => {
    const outfits = [
      outfit(1, "work", "cold", "2027-03-20"),
      outfit(2, "work", "cold", "2027-03-10"),
      outfit(3, "work", "cold"),
      outfit(4, "work", "cold"),
    ];
    expect(asked(outfits, "cold", "2027-03-30").map(([id]) => id)).toEqual([3, 4, 2, 1]);
    // The day counted from is the phone's, late in the evening too.
    vi.stubEnv("TZ", "America/New_York");
    expect(localDay(new Date(2027, 2, 30, 23, 30))).toBe("2027-03-30");
  });

  it("AC-7: with no rested match, one step away comes first, then resting matches", () => {
    const outfits = [
      outfit(1, "work", "cold", "2027-03-27"),
      outfit(2, "work", "cold", "2027-03-30"),
      outfit(3, "work", "cold", "2027-03-29"),
      outfit(4, "work", "mild", "2027-03-01"),
      outfit(5, "work", "mild"),
      outfit(6, "work", "mild", "2027-03-28"), // Resting, one step away: not offered.
      outfit(7, "work", "warm"), // Two steps away: not offered.
      outfit(8, "casual", "cold"),
    ];
    const mild = "No Cold outfit is free today. This one is for Mild.";
    expect(asked(outfits, "cold", "2027-03-30")).toEqual([
      [5, mild],
      [4, mild],
      [1, "You wore this 3 days ago"],
      [3, "You wore this yesterday"],
      [2, "You wore this today"],
    ]);
    expect(asked([outfit(7, "work", "warm")], "cold", "2027-03-30")).toEqual([]);
  });

  it("AC-19: with no match saved at all, the reason says so, and not that none is free", () => {
    const outfits = [
      outfit(1, "work", "mild"),
      outfit(2, "casual", "cold"), // Another occasion: not a match for Work.
    ];
    const reason = "You haven't saved a Cold outfit for Work yet. This one is for Mild.";
    expect(asked(outfits, "cold", "2027-03-30")).toEqual([[1, reason]]);
  });

  it("AC-7: both neighbours of Mild are one list, and a rested match shuts out the rest", () => {
    const outfits = [
      outfit(1, "work", "warm", "2027-03-10"),
      outfit(2, "work", "cold", "2027-03-01"),
      outfit(3, "work", "cold"),
      outfit(4, "work", "warm"),
      outfit(5, "work", "mild", "2027-03-29"),
    ];
    const reason = (warmth: string) => `No Mild outfit is free today. This one is for ${warmth}.`;
    expect(asked(outfits, "mild", "2027-03-30")).toEqual([
      [3, reason("Cold")],
      [4, reason("Warm")],
      [2, reason("Cold")],
      [1, reason("Warm")],
      [5, "You wore this yesterday"],
    ]);
    expect(asked([...outfits, outfit(6, "work", "mild")], "mild", "2027-03-30")).toEqual([
      [6, null],
    ]);
  });
});
