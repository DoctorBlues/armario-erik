import type { Look, Piece, UserState, WearEntry } from "./types";

const DB_NAME = "armario-erik-offline-v1";
const DB_VERSION = 2;
const STORE_PHOTOS = "photos";
const STORE_SNAPSHOTS = "snapshots";
const STORE_PENDING = "pending_mutations";

interface CachedPhotoRecord {
  id: string;
  key: string;
  blob: Blob;
  savedAt: number;
}

export interface OfflineSnapshot {
  uid: string;
  pieces: Piece[];
  looks: Look[];
  history: WearEntry[];
  userState: UserState;
  savedAt: number;
}

export type PendingTable = "pieces" | "looks" | "wear_history" | "user_state";
export type PendingOperation = "insert" | "upsert" | "update" | "delete";

export interface PendingFilter {
  col: string;
  op: "eq" | "in";
  val: string | number | boolean | string[];
}

export interface PendingMutationInput {
  uid: string;
  table: PendingTable;
  operation: PendingOperation;
  filters?: PendingFilter[];
  data?: Record<string, unknown>;
  onConflict?: string;
}

export interface PendingMutation extends PendingMutationInput {
  seq: number;
  createdAt: number;
}

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB indisponível"));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_PHOTOS)) {
        db.createObjectStore(STORE_PHOTOS, { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains(STORE_SNAPSHOTS)) {
        db.createObjectStore(STORE_SNAPSHOTS, { keyPath: "uid" });
      }
      if (!db.objectStoreNames.contains(STORE_PENDING)) {
        const store = db.createObjectStore(STORE_PENDING, {
          keyPath: "seq",
          autoIncrement: true,
        });
        store.createIndex("by_uid", "uid", { unique: false });
      }
    };
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => {
        db.close();
        dbPromise = null;
      };
      resolve(db);
    };
    req.onerror = () => {
      dbPromise = null;
      reject(req.error);
    };
  });
  return dbPromise;
}

export function photoCacheKey(piece: Pick<Piece, "photo_path" | "photo_version">): string | null {
  if (!piece.photo_path) return null;
  return `${piece.photo_path}@v${piece.photo_version || 1}`;
}

export async function loadOfflineSnapshot(uid: string): Promise<OfflineSnapshot | null> {
  try {
    const db = await openDb();
    return await new Promise((resolve) => {
      const tx = db.transaction(STORE_SNAPSHOTS, "readonly");
      const req = tx.objectStore(STORE_SNAPSHOTS).get(uid);
      req.onsuccess = () => resolve((req.result as OfflineSnapshot) || null);
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

export async function saveOfflineSnapshot(snapshot: OfflineSnapshot): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_SNAPSHOTS, "readwrite");
      tx.objectStore(STORE_SNAPSHOTS).put(snapshot);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Non-fatal in private browsing / quota exceeded
  }
}

// --- Offline Pending Mutation Queue ---

export async function enqueuePendingMutations(items: PendingMutationInput[]): Promise<number> {
  if (items.length === 0) return 0;
  const uid = items[0].uid;
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_PENDING, "readwrite");
    const store = tx.objectStore(STORE_PENDING);
    const now = Date.now();
    for (const item of items) {
      store.add({
        uid: item.uid,
        table: item.table,
        operation: item.operation,
        ...(item.filters ? { filters: item.filters } : {}),
        ...(item.data ? { data: item.data } : {}),
        ...(item.onConflict ? { onConflict: item.onConflict } : {}),
        createdAt: now,
      });
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  return countPendingMutations(uid);
}

export async function listPendingMutations(uid: string): Promise<PendingMutation[]> {
  try {
    const db = await openDb();
    return await new Promise<PendingMutation[]>((resolve) => {
      const tx = db.transaction(STORE_PENDING, "readonly");
      const store = tx.objectStore(STORE_PENDING);
      const req = store.getAll();
      req.onsuccess = () => {
        const all = (req.result as PendingMutation[]) || [];
        const filtered = all
          .filter((m) => m.uid === uid)
          .sort((a, b) => a.seq - b.seq);
        resolve(filtered);
      };
      req.onerror = () => resolve([]);
    });
  } catch {
    return [];
  }
}

export async function countPendingMutations(uid: string): Promise<number> {
  const list = await listPendingMutations(uid);
  return list.length;
}

export async function removePendingMutation(seq: number): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_PENDING, "readwrite");
    tx.objectStore(STORE_PENDING).delete(seq);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

// --- Photo Cache ---

export async function hydrateCachedPhotos(pieces: Piece[]): Promise<{
  urls: Record<string, string>;
  missing: Piece[];
  cachedCount: number;
  totalWithPhoto: number;
}> {
  const withPhoto = pieces.filter((p) => Boolean(p.photo_path));
  const urls: Record<string, string> = {};
  const missing: Piece[] = [];

  try {
    const db = await openDb();
    const allRecords = await new Promise<CachedPhotoRecord[]>((resolve) => {
      const tx = db.transaction(STORE_PHOTOS, "readonly");
      const req = tx.objectStore(STORE_PHOTOS).getAll();
      req.onsuccess = () => resolve((req.result as CachedPhotoRecord[]) || []);
      req.onerror = () => resolve([]);
    });

    const byId = new Map(allRecords.map((r) => [r.id, r]));
    for (const p of withPhoto) {
      const expectedKey = photoCacheKey(p);
      const rec = byId.get(p.id);
      if (rec && expectedKey && rec.key === expectedKey && rec.blob && rec.blob.size > 0) {
        urls[p.id] = URL.createObjectURL(rec.blob);
      } else {
        missing.push(p);
      }
    }
    return {
      urls,
      missing,
      cachedCount: Object.keys(urls).length,
      totalWithPhoto: withPhoto.length,
    };
  } catch {
    return {
      urls: {},
      missing: withPhoto,
      cachedCount: 0,
      totalWithPhoto: withPhoto.length,
    };
  }
}

export async function putCachedPhoto(
  id: string,
  key: string,
  blob: Blob
): Promise<string> {
  const objUrl = URL.createObjectURL(blob);
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_PHOTOS, "readwrite");
      const rec: CachedPhotoRecord = { id, key, blob, savedAt: Date.now() };
      tx.objectStore(STORE_PHOTOS).put(rec);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore storage quota issues; objectUrl still works for current session
  }
  return objUrl;
}

export async function downloadAndCachePhotos(
  missing: Piece[],
  signedUrls: Record<string, string>,
  onBatch: (batchUrls: Record<string, string>, cachedDelta: number) => void,
  concurrency = 6
): Promise<void> {
  const queue = missing.filter((p) => Boolean(signedUrls[p.id]));
  if (queue.length === 0) return;

  for (let i = 0; i < queue.length; i += concurrency) {
    const slice = queue.slice(i, i + concurrency);
    const batchUrls: Record<string, string> = {};
    let delta = 0;
    await Promise.all(
      slice.map(async (p) => {
        const remote = signedUrls[p.id];
        const key = photoCacheKey(p);
        if (!remote || !key) return;
        try {
          const resp = await fetch(remote);
          if (!resp.ok) return;
          const blob = await resp.blob();
          if (blob.size === 0) return;
          batchUrls[p.id] = await putCachedPhoto(p.id, key, blob);
          delta++;
        } catch {
          // Leave remote URL fallback untouched if fetch fails
        }
      })
    );
    if (Object.keys(batchUrls).length > 0) {
      onBatch(batchUrls, delta);
    }
  }
}

export async function clearOfflinePhotoCache(): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_PHOTOS, "readwrite");
      tx.objectStore(STORE_PHOTOS).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // ignore
  }
}

export async function getPhotoCacheStats(): Promise<{ count: number; bytes: number }> {
  try {
    const db = await openDb();
    const allRecords = await new Promise<CachedPhotoRecord[]>((resolve) => {
      const tx = db.transaction(STORE_PHOTOS, "readonly");
      const req = tx.objectStore(STORE_PHOTOS).getAll();
      req.onsuccess = () => resolve((req.result as CachedPhotoRecord[]) || []);
      req.onerror = () => resolve([]);
    });
    const bytes = allRecords.reduce((acc, r) => acc + (r.blob?.size || 0), 0);
    return { count: allRecords.length, bytes };
  } catch {
    return { count: 0, bytes: 0 };
  }
}
