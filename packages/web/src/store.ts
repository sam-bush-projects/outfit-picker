import type { Outfit } from "./pick.js";

export type Store = {
  add(outfit: Omit<Outfit, "id">): Promise<void>;
  /** All of them or none. Gives the new ids. */
  addAll(outfits: Omit<Outfit, "id">[]): Promise<number[]>;
  list(): Promise<Outfit[]>;
  setWorn(id: number, worn: string | null): Promise<void>;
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
      transaction.onabort = () => reject(transaction.error);
    });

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
    setWorn: async (id, worn) => {
      await run("readwrite", (s) => {
        const get = s.get(id);
        get.onsuccess = () => s.put({ ...get.result, worn });
        return get;
      });
    },
    close: () => db.close(),
  };
}
