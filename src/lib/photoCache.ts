import type { Look, Piece, UserState, WearEntry } from "./types";

const DB_NAME = "armario-erik-offline-v1";
const DB_VERSION = 2;
const STORE_PHOTOS = "photos";
const STORE_SNAPSHOTS = "snapshots";
const STORE_PENDING = "pending_mutations";
const FALLBACK_PENDING_KEY = "armario-erik-pending-fallback-v1";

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
      dbPromise = null;
      reject(new Error("IndexedDB indisponível"));
      return;
    }

    let settled = false;
    const fail = (err: unknown) => {
      if (settled) return;
      settled = true;
      dbPromise = null;
      reject(err);
    };

    // Guard against stale v1 tabs holding an open IDB connection without onversionchange
    const timer = setTimeout(() => {
      fail(new Error("IDB_OPEN_TIMEOUT"));
    }, 1500);

    const req = indexedDB.open(DB_NAME, DB_VERSION);

    req.onblocked = () => {
      // Give stale tabs a short grace window, then unblock the app cleanly
      setTimeout(() => {
        fail(new Error("IDB_UPGRADE_BLOCKED"));
      }, 400);
    };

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
      clearTimeout(timer);
      const db = req.result;
      if (settled) {
        db.close();
        return;
      }
      settled = true;
      db.onversionchange = () => {
        db.close();
        dbPromise = null;
      };
      resolve(db);
    };

    req.onerror = () => {
      clearTimeout(timer);
      fail(req.error || new Error("IDB_OPEN_ERROR"));
    };
  });
  return dbPromise;
}

// Emergency localStorage mirror ONLY used when IDB v2 upgrade is blocked by an older open tab
function readFallbackQueue(): PendingMutation[] {
  try {
    const raw = localStorage.getItem(FALLBACK_PENDING_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as PendingMutation[]) : [];
  } catch {
    return [];
  }
}

function writeFallbackQueue(items: PendingMutation[]): void {
  try {
    if (items.length === 0) localStorage.removeItem(FALLBACK_PENDING_KEY);
    else localStorage.setItem(FALLBACK_PENDING_KEY, JSON.stringify(items));
  } catch {
    // ignore quota errors
  }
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
    // Non-fatal in private browsing / blocked IDB / quota exceeded
  }
}

// --- Offline Pending Mutation Queue ---

export async function enqueuePendingMutations(items: PendingMutationInput[]): Promise<number> {
  if (items.length === 0) return 0;
  const uid = items[0].uid;
  const now = Date.now();
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_PENDING, "readwrite");
      const store = tx.objectStore(STORE_PENDING);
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
  } catch {
    const existing = readFallbackQueue();
    let nextId = existing.reduce((m, x) => Math.max(m, Math.abs(x.seq)), 0) + 1;
    for (const item of items) {
      existing.push({
        ...item,
        seq: -(nextId++),
        createdAt: now,
      });
    }
    writeFallbackQueue(existing);
  }
  return countPendingMutations(uid);
}

export async function listPendingMutations(uid: string): Promise<PendingMutation[]> {
  const fallback = readFallbackQueue().filter((m) => m.uid === uid);
  try {
    const db = await openDb();
    const idbItems = await new Promise<PendingMutation[]>((resolve) => {
      const tx = db.transaction(STORE_PENDING, "readonly");
      const req = tx.objectStore(STORE_PENDING).getAll();
      req.onsuccess = () => {
        const all = (req.result as PendingMutation[]) || [];
        resolve(all.filter((m) => m.uid === uid));
      };
      req.onerror = () => resolve([]);
    });
    return [...fallback, ...idbItems].sort((a, b) => {
      if (a.createdAt !== b.createdAt) return a.createdAt - b.createdAt;
      if (a.seq < 0 && b.seq < 0) return Math.abs(a.seq) - Math.abs(b.seq);
      return a.seq - b.seq;
    });
  } catch {
    return fallback.sort((a, b) => {
      if (a.createdAt !== b.createdAt) return a.createdAt - b.createdAt;
      return Math.abs(a.seq) - Math.abs(b.seq);
    });
  }
}

export async function countPendingMutations(uid: string): Promise<number> {
  const list = await listPendingMutations(uid);
  return list.length;
}

export async function removePendingMutation(seq: number): Promise<void> {
  if (seq < 0) {
    const next = readFallbackQueue().filter((m) => m.seq !== seq);
    writeFallbackQueue(next);
    return;
  }
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_PENDING, "readwrite");
      tx.objectStore(STORE_PENDING).delete(seq);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // ignore
  }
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
    // Ignore storage quota / blocked IDB; objectUrl still works for current session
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
