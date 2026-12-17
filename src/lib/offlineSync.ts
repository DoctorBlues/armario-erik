import {
  countPendingMutations,
  enqueuePendingMutations,
  listPendingMutations,
  removePendingMutation,
  type PendingFilter,
  type PendingMutationInput,
} from "./photoCache";
import { supabase } from "./supabase";

export interface MutationResult {
  ok: boolean;
  queued: boolean;
  pendingCount: number;
  errorMessage?: string;
}

export interface FlushResult {
  flushed: number;
  remaining: number;
  rejectedErrors: string[];
  stoppedByNetwork: boolean;
}

export function isNetworkFailure(error: unknown, status?: number): boolean {
  if (typeof navigator !== "undefined" && !navigator.onLine) return true;
  if (typeof status === "number" && status >= 400) return false;
  if (error instanceof TypeError) return true;
  if (error && typeof error === "object") {
    const e = error as { message?: string; code?: string };
    if (e.code && e.code.length > 0) return false;
    const msg = (e.message || "").toLowerCase();
    if (
      msg.includes("failed to fetch") ||
      msg.includes("networkerror") ||
      msg.includes("load failed") ||
      msg.includes("network request failed") ||
      msg.includes("fetch failed") ||
      msg.includes("internet_disconnected") ||
      msg.includes("err_network")
    ) {
      return true;
    }
    if (status === 0) return true;
  }
  return false;
}

function applyFilters<T>(query: T, filters?: PendingFilter[]): T {
  let q = query as unknown as {
    eq: (col: string, val: unknown) => typeof q;
    in: (col: string, val: unknown[]) => typeof q;
  };
  for (const f of filters || []) {
    if (f.op === "eq") {
      q = q.eq(f.col, f.val);
    } else if (f.op === "in" && Array.isArray(f.val)) {
      q = q.in(f.col, f.val);
    }
  }
  return q as unknown as T;
}

async function runSingleSupabaseMutation(m: PendingMutationInput): Promise<{
  error: { message: string; code?: string } | null;
  status?: number;
}> {
  try {
    if (m.operation === "insert") {
      const res = await supabase.from(m.table).insert(m.data || {});
      return { error: res.error, status: res.status };
    }
    if (m.operation === "upsert") {
      const res = await supabase
        .from(m.table)
        .upsert(m.data || {}, m.onConflict ? { onConflict: m.onConflict } : undefined);
      return { error: res.error, status: res.status };
    }
    if (m.operation === "update") {
      const q = applyFilters(supabase.from(m.table).update(m.data || {}), m.filters);
      const res = await q;
      return { error: res.error, status: res.status };
    }
    if (m.operation === "delete") {
      const q = applyFilters(supabase.from(m.table).delete(), m.filters);
      const res = await q;
      return { error: res.error, status: res.status };
    }
    return { error: { message: `Operação inválida: ${String(m.operation)}` }, status: 400 };
  } catch (err) {
    return {
      error: {
        message: err instanceof Error ? err.message : String(err),
      },
      status: 0,
    };
  }
}

/**
 * Runs a batch of Supabase writes in order.
 * - If offline or a network error occurs, queues all remaining writes in IndexedDB.
 * - If Supabase rejects a write (non-network error), stops immediately and returns ok: false
 *   so the caller can roll back optimistic UI state and surface the error in a toast.
 */
export async function executeMutationsWithQueue(
  uid: string,
  mutations: PendingMutationInput[]
): Promise<MutationResult> {
  if (mutations.length === 0) {
    return { ok: true, queued: false, pendingCount: await countPendingMutations(uid) };
  }

  // If offline OR already have pending items ahead of us, enqueue to preserve strict FIFO order!
  const existingPending = await countPendingMutations(uid);
  if ((typeof navigator !== "undefined" && !navigator.onLine) || existingPending > 0) {
    const pendingCount = await enqueuePendingMutations(mutations);
    return { ok: true, queued: true, pendingCount };
  }

  for (let i = 0; i < mutations.length; i++) {
    const m = mutations[i];
    const { error, status } = await runSingleSupabaseMutation(m);
    if (!error) continue;

    if (isNetworkFailure(error, status)) {
      const pendingCount = await enqueuePendingMutations(mutations.slice(i));
      return { ok: true, queued: true, pendingCount };
    }

    return {
      ok: false,
      queued: false,
      pendingCount: await countPendingMutations(uid),
      errorMessage: error.message || "Falha ao gravar no Supabase.",
    };
  }

  return { ok: true, queued: false, pendingCount: await countPendingMutations(uid) };
}

const inflightFlushes = new Map<string, Promise<FlushResult>>();

export function flushPendingMutations(uid: string): Promise<FlushResult> {
  const existing = inflightFlushes.get(uid);
  if (existing) return existing;

  const task = (async (): Promise<FlushResult> => {
    const items = await listPendingMutations(uid);
    if (items.length === 0) {
      return { flushed: 0, remaining: 0, rejectedErrors: [], stoppedByNetwork: false };
    }
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      return {
        flushed: 0,
        remaining: items.length,
        rejectedErrors: [],
        stoppedByNetwork: true,
      };
    }

    let flushed = 0;
    const rejectedErrors: string[] = [];
    let stoppedByNetwork = false;

    for (const item of items) {
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        stoppedByNetwork = true;
        break;
      }

      const { error, status } = await runSingleSupabaseMutation(item);
      if (!error) {
        await removePendingMutation(item.seq);
        flushed++;
        continue;
      }

      if (isNetworkFailure(error, status)) {
        stoppedByNetwork = true;
        break;
      }

      // Transient 5xx server outage: keep queued to retry later without losing data
      if (typeof status === "number" && status >= 500) {
        stoppedByNetwork = true;
        rejectedErrors.push(error.message || `Erro do servidor (${status})`);
        break;
      }

      // Permanent 4xx rejection from Supabase (e.g. RLS or invalid payload): discard and report
      await removePendingMutation(item.seq);
      rejectedErrors.push(`${item.table} (${item.operation}): ${error.message}`);
    }

    const remaining = await countPendingMutations(uid);
    return { flushed, remaining, rejectedErrors, stoppedByNetwork };
  })();

  inflightFlushes.set(uid, task);
  task.finally(() => {
    inflightFlushes.delete(uid);
  });
  return task;
}

export function generateUuid(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  // RFC 4122 v4 fallback
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}
