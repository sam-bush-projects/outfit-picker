import type { Outfit } from "./pick.js";

export type Store = {
  add(outfit: Omit<Outfit, "id">): Promise<void>;
  /** All of them or none. Gives the new ids. */
  addAll(outfits: Omit<Outfit, "id">[]): Promise<number[]>;
  list(): Promise<Outfit[]>;
  /** The id of every outfit, without loading a photo. */
  ids(): Promise<number[]>;
  get(id: number): Promise<Outfit | undefined>;
  /** Fails, as `setTags()` does, if there is no such outfit. */
  setWorn(id: number, worn: string | null): Promise<void>;
  setTags(id: number, tags: Partial<Pick<Outfit, "occasion" | "warmth">>): Promise<void>;
  /** Gives the outfit as it was. Fails if there is no such outfit. */
  remove(id: number): Promise<Outfit>;
  close(): void;
};

/** The error of a write that didn't fit on the phone. */
export const outOfSpace = (error: unknown) =>
  error instanceof DOMException && error.name === "QuotaExceededError";

export async function openStore(factory: IDBFactory = indexedDB): Promise<Store> {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const open = factory.open("outfit-picker", 1);
    open.onupgradeneeded = () => {
      open.result.createObjectStore("outfits", { keyPath: "id", autoIncrement: true });
    };
    open.onsuccess = () => resolve(open.result);
    open.onerror = () => reject(open.error);
  });

  /** Resolves once the whole transaction has completed, so a write is really kept. */
  const run = <T>(mode: IDBTransactionMode, work: (s: IDBObjectStore) => IDBRequest<T>) =>
    new Promise<T>((resolve, reject) => {
      const transaction = db.transaction("outfits", mode);
      const request = work(transaction.objectStore("outfits"));
      transaction.oncomplete = () => resolve(request.result);
      // No error means it was aborted here.
      transaction.onabort = () => reject(transaction.error ?? new Error("Nothing was written"));
    });

  /** Reads and writes in one transaction, so it can't undo another change to the outfit. */
  const onSaved = (id: number, write: (s: IDBObjectStore, saved: Outfit) => void) =>
    run<Outfit>("readwrite", (s) => {
      const get = s.get(id);
      get.onsuccess = () => {
        // Not a throw: in a browser that would also be an uncaught error on the page.
        if (get.result) write(s, get.result);
        else s.transaction.abort();
      };
      return get;
    });

  const change = async (id: number, changes: Partial<Outfit>) => {
    await onSaved(id, (s, saved) => s.put({ ...saved, ...changes }));
  };

  return {
    add: async (outfit) => {
      await run("readwrite", (s) => s.add(outfit));
    },
    addAll: (outfits) =>
      new Promise((resolve, reject) => {
        const transaction = db.transaction("outfits", "readwrite");
        const ids: number[] = [];
        transaction.oncomplete = () => resolve(ids);
        transaction.onabort = () => reject(transaction.error);
        try {
          for (const outfit of outfits) {
            const request = transaction.objectStore("outfits").add(outfit);
            request.onsuccess = () => ids.push(request.result as number);
          }
        } catch (error) {
          transaction.abort(); // Or the earlier ones would still be kept.
          reject(error);
        }
      }),
    list: () => run<Outfit[]>("readonly", (s) => s.getAll()),
    ids: async () => (await run("readonly", (s) => s.getAllKeys())) as number[],
    get: (id) => run<Outfit | undefined>("readonly", (s) => s.get(id)),
    setWorn: (id, worn) => change(id, { worn }),
    setTags: change,
    remove: (id) => onSaved(id, (s) => s.delete(id)),
    close: () => db.close(),
  };
}
