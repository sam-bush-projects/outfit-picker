// @vitest-environment node
import { IDBFactory } from "fake-indexeddb";
import { describe, expect, it } from "vitest";
import { openStore } from "../src/store.js";

const photo = (...bytes: number[]) => ({ bytes: new Uint8Array(bytes).buffer, type: "image/jpeg" });
const plain = <T extends { photo: { bytes: ArrayBuffer } }>(o: T) => ({
  ...o,
  photo: { ...o.photo, bytes: [...new Uint8Array(o.photo.bytes)] },
});

describe("first-outfit", () => {
  it("AC-2: two outfits come back after the store is closed and opened again", async () => {
    const factory = new IDBFactory();
    const outfits = [
      { photo: photo(1, 2, 3), occasion: "work", warmth: "cold", worn: null },
      { photo: photo(4, 5), occasion: "casual", warmth: "warm", worn: "2027-03-01" },
    ] as const;
    const first = await openStore(factory);
    for (const outfit of outfits) await first.add(outfit);
    first.close();
    const saved = (await (await openStore(factory)).list()).map(plain);
    expect(saved).toEqual(outfits.map((o) => ({ ...plain(o), id: expect.any(Number) })));
  });
});
