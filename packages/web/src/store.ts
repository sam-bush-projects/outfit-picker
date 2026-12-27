import type { Outfit } from "./pick.js";

export type Store = {
  add(outfit: Omit<Outfit, "id">): Promise<void>;
  list(): Promise<Outfit[]>;
  setWorn(id: number, worn: string | null): Promise<void>;
  close(): void;
};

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
