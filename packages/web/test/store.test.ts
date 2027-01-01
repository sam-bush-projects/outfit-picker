// @vitest-environment node
import { IDBFactory, IDBObjectStore } from "fake-indexeddb";
import { describe, expect, it, vi } from "vitest";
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

  it("AC-15: an add the full phone aborts rejects, and the earlier outfit is unchanged", async () => {
    const store = await openStore(new IDBFactory());
    const outfit = { photo: photo(1, 2), occasion: "work", warmth: "cold", worn: null } as const;
    await store.add(outfit);
    const earlier = (await store.list()).map(plain);
    const real = IDBObjectStore.prototype.add;
    vi.spyOn(IDBObjectStore.prototype, "add").mockImplementationOnce(function (
      this: InstanceType<typeof IDBObjectStore>,
      value,
    ) {
      const request = real.call(this, value);
      // As on a full phone: the write is accepted, then the transaction aborts. The public
      // abort() leaves `error` null, so this uses the library's own abort with a name.
      const transaction = this.transaction as unknown as { _abort(name: string): void };
      request.addEventListener("success", () => transaction._abort("QuotaExceededError"));
      return request;
    });
    await expect(store.add({ ...outfit, photo: photo(3) })).rejects.toMatchObject({
      name: "QuotaExceededError",
    });
    expect((await store.list()).map(plain)).toEqual(earlier);
  });
});

describe("outfit-backup", () => {
  it("AC-6: an add that throws at once keeps none of the others, and addAll rejects", async () => {
    const store = await openStore(new IDBFactory());
    const outfit = { photo: photo(1), occasion: "work", warmth: "cold", worn: null } as const;
    const uncopyable = { ...outfit, extra: () => {} }; // `add` throws on a function.
    await expect(store.addAll([outfit, uncopyable])).rejects.toMatchObject({
      name: "DataCloneError",
    });
    expect(await store.list()).toEqual([]);
  });

  it.each(["setTags", "setWorn"] as const)(
    "AC-11: %s() on a missing outfit rejects and stores nothing",
    async (write) => {
      const store = await openStore(new IDBFactory());
      const saved =
        write === "setTags" ? store.setTags(7, { warmth: "mild" }) : store.setWorn(7, "2026-12-29");
      await expect(saved).rejects.toThrow();
      expect(await store.list()).toEqual([]);
    },
  );

  it("AC-16: ids() gives the id of every outfit, without reading one", async () => {
    const store = await openStore(new IDBFactory());
    const outfit = { photo: photo(1), occasion: "work", warmth: "cold", worn: null } as const;
    const ids = await store.addAll([outfit, outfit, outfit]);
    await store.remove(ids[1]!);
    const reads = vi.spyOn(IDBObjectStore.prototype, "getAll");
    expect(await store.ids()).toEqual([ids[0], ids[2]]);
    expect(reads).not.toHaveBeenCalled();
  });

  it("AC-12: remove() takes the outfit out and gives it as it was", async () => {
    const store = await openStore(new IDBFactory());
    await store.add({ photo: photo(1, 2), occasion: "work", warmth: "cold", worn: "2026-12-01" });
    const [saved] = await store.list();
    expect(plain(await store.remove(saved!.id))).toEqual(plain(saved!));
    expect(await store.list()).toEqual([]);
  });

  it("AC-13: remove() on a missing outfit rejects", async () => {
    const store = await openStore(new IDBFactory());
    await expect(store.remove(7)).rejects.toThrow();
  });
});
