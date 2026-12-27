import { describe, expect, it } from "vitest";
import { pick, type Occasion, type Outfit, type Warmth } from "../src/pick.js";

const outfit = (id: number, occasion: Occasion, warmth: Warmth): Outfit => {
  const photo = { bytes: new ArrayBuffer(1), type: "image/jpeg" };
  return { id, photo, occasion, warmth, worn: null };
};

describe("first-outfit", () => {
  it("AC-3: only the outfit matching both the occasion and the warmth is suggested", () => {
    const match = outfit(1, "work", "cold");
    const outfits = [match, outfit(2, "work", "warm"), outfit(3, "casual", "cold")];
    expect(pick(outfits, "work", "cold")).toEqual([match]);
  });
});
