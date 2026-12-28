import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { RotateCcw } from "lucide-react";
import { AppShell } from "./components/AppShell";
import { LoginScreen } from "./components/LoginScreen";
import type { NewPiecePrefill } from "./components/NewPieceModal";
import type { SaveLookDraft } from "./components/SaveLookModal";
import type { BuilderInitialRequest } from "./views/BuilderView";
import { renderEditorialLookCard } from "./lib/cardExport";
import {
  countValidCombinations,
  isBaseTop,
  isBottom,
  isLayer,
  isShoe,
  maxWearsBeforeWash,
  PERFIL,
} from "./lib/engine";
import {
  executeMutationsWithQueue,
  flushPendingMutations,
  generateUuid,
  isNetworkFailure,
  type MutationResult,
} from "./lib/offlineSync";
import {
  clearOfflinePhotoCache,
  countPendingMutations,
  downloadAndCachePhotos,
  enqueuePendingMutations,
  getPhotoCacheStats,
  hydrateCachedPhotos,
  loadOfflineSnapshot,
  photoCacheKey,
  putCachedPhoto,
  saveOfflineSnapshot,
  type PendingMutationInput,
} from "./lib/photoCache";
import { fetchSignedPhotoMap, PHOTO_BUCKET, supabase } from "./lib/supabase";
import { disconnectTvCastChannel, sendTvCast } from "./lib/tvCast";
import {
  DEFAULT_WEEK,
  type Decision,
  type FitMode,
  type ForecastDay,
  type Look,
  type OutfitRec,
  type Piece,
  type SavedFavoriteLook,
  type Season,
  type TabKey,
  type UserState,
  type WeatherBand,
  type WearEntry,
  type WeekDayConfig,
} from "./lib/types";
import { TodayView } from "./views/TodayView";

// Code-split secondary views & heavy studio modals (keeps initial mobile bundle fast)
const BuilderView = lazy(() => import("./views/BuilderView").then((m) => ({ default: m.BuilderView })));
const WeekPackView = lazy(() => import("./views/WeekPackView").then((m) => ({ default: m.WeekPackView })));
const LaundryView = lazy(() => import("./views/LaundryView").then((m) => ({ default: m.LaundryView })));
const WardrobeView = lazy(() => import("./views/WardrobeView").then((m) => ({ default: m.WardrobeView })));
const ShoppingView = lazy(() => import("./views/ShoppingView").then((m) => ({ default: m.ShoppingView })));

const PieceStudioModal = lazy(() =>
  import("./components/PieceStudioModal").then((m) => ({ default: m.PieceStudioModal }))
);
const NewPieceModal = lazy(() =>
  import("./components/NewPieceModal").then((m) => ({ default: m.NewPieceModal }))
);
const RapidReviewModal = lazy(() =>
  import("./components/RapidReviewModal").then((m) => ({ default: m.RapidReviewModal }))
);
const CardPreviewModal = lazy(() =>
  import("./components/CardPreviewModal").then((m) => ({ default: m.CardPreviewModal }))
);
const SaveLookModal = lazy(() =>
  import("./components/SaveLookModal").then((m) => ({ default: m.SaveLookModal }))
);
const AnchorPickerModal = lazy(() =>
  import("./components/AnchorPickerModal").then((m) => ({ default: m.AnchorPickerModal }))
);

const EMPTY_STATE: UserState = {
  theme: "light",
  favorites: [],
  week_config: DEFAULT_WEEK,
  triage_done: {},
  bought: {},
  pack_checked: {},
  wear_since_wash: {},
};

function ViewFallback() {
  return (
    <div className="studio-card p-10 text-center text-sm text-[var(--ink-2)] animate-pulse">
      Carregando…
    </div>
  );
}

interface ToastPayload {
  msg: string;
  undo?: () => void;
  action?: { label: string; onClick: () => void };
}

function buildUserStateRow(uid: string, st: UserState): Record<string, unknown> {
  return {
    user_id: uid,
    theme: st.theme,
    favorites: st.favorites,
    week_config: st.week_config,
    triage_done: st.triage_done,
    bought: st.bought,
    pack_checked: st.pack_checked,
    wear_since_wash: st.wear_since_wash,
    updated_at: new Date().toISOString(),
  };
}

export function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== "undefined" ? navigator.onLine : true
  );

  const [pieces, setPieces] = useState<Piece[]>([]);
  const [looks, setLooks] = useState<Look[]>([]);
  const [history, setHistory] = useState<WearEntry[]>([]);
  const [userState, setUserState] = useState<UserState>(EMPTY_STATE);
  const [photoUrls, setPhotoUrls] = useState<Record<string, string>>({});
  const [dataLoading, setDataLoading] = useState(false);
  const [pendingSyncCount, setPendingSyncCount] = useState(0);
  const [syncingPending, setSyncingPending] = useState(false);
  const [offlineCacheStatus, setOfflineCacheStatus] = useState({
    cached: 0,
    total: 0,
    bytes: 0,
    syncing: false,
  });

  // Always-fresh refs for rollbacks, offline snapshots and multi-step writes
  const piecesRef = useRef<Piece[]>([]);
  const looksRef = useRef<Look[]>([]);
  const historyRef = useRef<WearEntry[]>([]);
  const userStateRef = useRef<UserState>(EMPTY_STATE);

  piecesRef.current = pieces;
  looksRef.current = looks;
  historyRef.current = history;
  userStateRef.current = userState;

  const signedAtRef = useRef(0);
  const objectUrlsRef = useRef<Record<string, string>>({});

  // UI state
  const [activeTab, setActiveTab] = useState<TabKey>("hoje");
  const switchTab = useCallback((tab: TabKey) => {
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
  }, []);
  const [inspectId, setInspectId] = useState<string | null>(null);
  const [newPieceOpen, setNewPieceOpen] = useState(false);
  const [newPiecePrefill, setNewPiecePrefill] = useState<NewPiecePrefill | null>(null);
  const [rapidOpen, setRapidOpen] = useState(false);
  const [todayAnchorId, setTodayAnchorId] = useState<string | null>(null);
  const [anchorPickerOpen, setAnchorPickerOpen] = useState(false);
  const [saveLookDraft, setSaveLookDraft] = useState<SaveLookDraft | null>(null);
  const [builderRequest, setBuilderRequest] = useState<BuilderInitialRequest | null>(null);

  const openBuilderWithPreset = useCallback(
    (preset: SavedFavoriteLook) => {
      setBuilderRequest({ preset, nonce: Date.now() });
      switchTab("montar");
    },
    [switchTab]
  );

  const openBuilderWithPiece = useCallback(
    (id: string, asLayer = false) => {
      const p = piecesRef.current.find((x) => x.id === id);
      if (!p) return;
      if (isBottom(p)) {
        setBuilderRequest({ locks: { B: id }, focusSlot: "T", nonce: Date.now() });
      } else if (isShoe(p)) {
        setBuilderRequest({ locks: { S: id }, focusSlot: "B", nonce: Date.now() });
      } else if (asLayer || (isLayer(p) && !isBaseTop(p))) {
        setBuilderRequest({ locks: { L: id }, focusSlot: "T", nonce: Date.now() });
      } else {
        setBuilderRequest({ locks: { T: id }, focusSlot: "B", nonce: Date.now() });
      }
      switchTab("montar");
    },
    [switchTab]
  );

  const openBuilderWithPair = useCallback(
    (idA: string, idB: string) => {
      const pA = piecesRef.current.find((x) => x.id === idA);
      const pB = piecesRef.current.find((x) => x.id === idB);
      const locks: Partial<{ T: string | null; L: string | null; B: string | null; S: string | null }> = {};
      [pA, pB].filter(Boolean).forEach((p) => {
        const piece = p as Piece;
        if (isBottom(piece)) locks.B = piece.id;
        else if (isShoe(piece)) locks.S = piece.id;
        else if (isLayer(piece) && !isBaseTop(piece)) locks.L = piece.id;
        else if (!locks.T) locks.T = piece.id;
        else if (isLayer(piece)) locks.L = piece.id;
      });
      const focusSlot = !locks.B ? "B" : !locks.T ? "T" : !locks.S ? "S" : "L";
      setBuilderRequest({ locks, focusSlot, nonce: Date.now() });
      switchTab("montar");
    },
    [switchTab]
  );
  const [cardPreview, setCardPreview] = useState<{
    dataUrl: string;
    filename: string;
    toBlob: () => Promise<Blob | null>;
  } | null>(null);

  // Weather state (Pelotas, RS)
  const [weather, setWeather] = useState<WeatherBand>("ameno");
  const [rain, setRain] = useState(false);
  const [liveTemp, setLiveTemp] = useState("Pelotas");
  const [liveSummary, setLiveSummary] = useState("Carregando previsão…");
  const [forecastDaily, setForecastDaily] = useState<ForecastDay[]>([]);

  // Toast with optional Undo & Action
  const [toast, setToast] = useState<ToastPayload | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const notify = useCallback(
    (msg: string, undo?: () => void, action?: { label: string; onClick: () => void }) => {
      setToast({ msg, undo, action });
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = window.setTimeout(
        () => setToast(null),
        undo || action ? 6500 : 3200
      );
    },
    []
  );

  // Immediately persist an up-to-date local snapshot (avoids losing edits on instant reload)
  const persistSnapshotNow = useCallback(
    async (
      uid: string,
      overrides?: {
        pieces?: Piece[];
        looks?: Look[];
        history?: WearEntry[];
        userState?: UserState;
      }
    ) => {
      const nextPieces = overrides?.pieces ?? piecesRef.current;
      if (nextPieces.length === 0) return;
      await saveOfflineSnapshot({
        uid,
        pieces: nextPieces,
        looks: overrides?.looks ?? looksRef.current,
        history: overrides?.history ?? historyRef.current,
        userState: overrides?.userState ?? userStateRef.current,
        savedAt: Date.now(),
      });
    },
    []
  );

  // Merge object URLs safely without leaking memory
  const mergePhotoUrls = useCallback((updates: Record<string, string>) => {
    Object.entries(updates).forEach(([id, nextUrl]) => {
      const prev = objectUrlsRef.current[id];
      if (prev && prev !== nextUrl && prev.startsWith("blob:")) {
        URL.revokeObjectURL(prev);
      }
      if (nextUrl.startsWith("blob:")) {
        objectUrlsRef.current[id] = nextUrl;
      } else {
        delete objectUrlsRef.current[id];
      }
    });
    setPhotoUrls((prev) => ({ ...prev, ...updates }));
  }, []);

  // Auth listener
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setAuthReady(true);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_ev, s) => {
      setSession(s);
      setAuthReady(true);
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  // Apply theme
  useEffect(() => {
    document.documentElement.dataset.theme = userState.theme;
  }, [userState.theme]);

  // Sync photos via IndexedDB offline cache first, then download only missing/changed versions
  const syncPhotosWithCache = useCallback(
    async (list: Piece[], forceDownload = false) => {
      const hydrated = await hydrateCachedPhotos(list);
      if (Object.keys(hydrated.urls).length > 0) {
        mergePhotoUrls(hydrated.urls);
      }
      const initialStats = await getPhotoCacheStats();
      setOfflineCacheStatus({
        cached: hydrated.cachedCount,
        total: hydrated.totalWithPhoto,
        bytes: initialStats.bytes,
        syncing: hydrated.missing.length > 0 && navigator.onLine,
      });

      const toFetch = forceDownload ? list.filter((p) => Boolean(p.photo_path)) : hydrated.missing;
      if (toFetch.length === 0 || !navigator.onLine) return;

      const signed = await fetchSignedPhotoMap(toFetch);
      signedAtRef.current = signed.signedAt;
      const immediateFallbacks: Record<string, string> = {};
      toFetch.forEach((p) => {
        if (!hydrated.urls[p.id] && signed.urls[p.id]) {
          immediateFallbacks[p.id] = signed.urls[p.id];
        }
      });
      if (Object.keys(immediateFallbacks).length > 0) {
        mergePhotoUrls(immediateFallbacks);
      }

      let cachedNow = forceDownload ? 0 : hydrated.cachedCount;
      await downloadAndCachePhotos(toFetch, signed.urls, (batchUrls, delta) => {
        mergePhotoUrls(batchUrls);
        cachedNow += delta;
        setOfflineCacheStatus((prev) => ({
          ...prev,
          cached: Math.min(prev.total, cachedNow),
          syncing: true,
        }));
      });

      const finalStats = await getPhotoCacheStats();
      setOfflineCacheStatus({
        cached: Math.min(hydrated.totalWithPhoto, finalStats.count),
        total: hydrated.totalWithPhoto,
        bytes: finalStats.bytes,
        syncing: false,
      });
    },
    [mergePhotoUrls]
  );

  // Persist offline snapshot whenever core data changes
  useEffect(() => {
    if (!session?.user?.id || pieces.length === 0) return;
    void saveOfflineSnapshot({
      uid: session.user.id,
      pieces,
      looks,
      history,
      userState,
      savedAt: Date.now(),
    });
  }, [session?.user?.id, pieces, looks, history, userState]);

  // Fetch fresh state from Supabase ONLY when pending offline queue is completely empty
  const fetchCloudStateIfQueueEmpty = useCallback(
    async (uid: string) => {
      if (!navigator.onLine) return;
      const remaining = await countPendingMutations(uid);
      setPendingSyncCount(remaining);
      if (remaining > 0) return;

      const [pRes, lRes, hRes, sRes] = await Promise.all([
        supabase.from("pieces").select("*").eq("user_id", uid).order("id"),
        supabase.from("looks").select("*").eq("user_id", uid).order("id"),
        supabase
          .from("wear_history")
          .select("*")
          .eq("user_id", uid)
          .order("worn_at", { ascending: false })
          .limit(60),
        supabase.from("user_state").select("*").eq("user_id", uid).maybeSingle(),
      ]);

      // Re-verify queue stayed empty while cloud fetch was in flight (avoid clobbering concurrent offline edits)
      const remainingAfter = await countPendingMutations(uid);
      setPendingSyncCount(remainingAfter);
      if (remainingAfter > 0) return;

      if (pRes.data) {
        const list = pRes.data as Piece[];
        piecesRef.current = list;
        setPieces(list);
        void syncPhotosWithCache(list);
      }
      if (lRes.data) {
        const list = lRes.data as Look[];
        looksRef.current = list;
        setLooks(list);
      }
      if (hRes.data) {
        const list = hRes.data as WearEntry[];
        historyRef.current = list;
        setHistory(list);
      }
      if (sRes.data) {
        const st = sRes.data as Partial<UserState>;
        const nextSt: UserState = {
          user_id: uid,
          theme: st.theme === "dark" ? "dark" : "light",
          favorites: Array.isArray(st.favorites) ? st.favorites : [],
          week_config:
            Array.isArray(st.week_config) && st.week_config.length === 7
              ? st.week_config
              : DEFAULT_WEEK,
          triage_done: st.triage_done || {},
          bought: st.bought || {},
          pack_checked: st.pack_checked || {},
          wear_since_wash: st.wear_since_wash || {},
        };
        userStateRef.current = nextSt;
        setUserState(nextSt);
      }
    },
    [syncPhotosWithCache]
  );

  // Flush offline mutation queue; only reload cloud data once queue reaches 0
  const flushQueueForUser = useCallback(
    async (uid: string, opts?: { notifySuccess?: boolean; refreshAfter?: boolean }) => {
      const before = await countPendingMutations(uid);
      setPendingSyncCount(before);
      if (before === 0) return { flushed: 0, remaining: 0 };

      if (!navigator.onLine) return { flushed: 0, remaining: before };

      setSyncingPending(true);
      try {
        const res = await flushPendingMutations(uid);
        setPendingSyncCount(res.remaining);

        if (res.rejectedErrors.length > 0) {
          notify(`Erro ao sincronizar pendência: ${res.rejectedErrors[0]}`);
        } else if (opts?.notifySuccess && res.flushed > 0 && res.remaining === 0) {
          notify(
            res.flushed === 1
              ? "1 alteração pendente sincronizada com a nuvem!"
              : `${res.flushed} alterações pendentes sincronizadas com a nuvem!`
          );
        }

        if (opts?.refreshAfter && res.remaining === 0) {
          await fetchCloudStateIfQueueEmpty(uid);
        }
        return { flushed: res.flushed, remaining: res.remaining };
      } finally {
        setSyncingPending(false);
      }
    },
    [fetchCloudStateIfQueueEmpty, notify]
  );

  // Load wardrobe data: 1) hydrate local snapshot -> 2) flush pending queue -> 3) cloud fetch ONLY if queue empty
  const loadWardrobeData = useCallback(
    async (uid: string) => {
      setDataLoading(true);
      try {
        // 1. Instant offline boot from IndexedDB
        const [snap, initialPending] = await Promise.all([
          loadOfflineSnapshot(uid),
          countPendingMutations(uid),
        ]);
        setPendingSyncCount(initialPending);

        if (snap && snap.pieces.length > 0) {
          piecesRef.current = snap.pieces;
          looksRef.current = snap.looks || [];
          historyRef.current = snap.history || [];
          const restoredState: UserState = {
            ...EMPTY_STATE,
            ...snap.userState,
            wear_since_wash: snap.userState?.wear_since_wash || {},
          };
          userStateRef.current = restoredState;

          setPieces(snap.pieces);
          setLooks(snap.looks || []);
          setHistory(snap.history || []);
          setUserState(restoredState);

          const cached = await hydrateCachedPhotos(snap.pieces);
          if (Object.keys(cached.urls).length > 0) {
            mergePhotoUrls(cached.urls);
          }
          const st = await getPhotoCacheStats();
          setOfflineCacheStatus({
            cached: cached.cachedCount,
            total: cached.totalWithPhoto,
            bytes: st.bytes,
            syncing: false,
          });
          setDataLoading(false);
        }

        if (!navigator.onLine) return;

        // 2. Flush any pending offline edits BEFORE fetching from Supabase
        const flushRes = await flushQueueForUser(uid, {
          notifySuccess: initialPending > 0,
          refreshAfter: false,
        });

        // 3. Only replace local state with cloud data once the queue is completely empty
        if (flushRes.remaining === 0) {
          await fetchCloudStateIfQueueEmpty(uid);
        }
      } finally {
        setDataLoading(false);
      }
    },
    [mergePhotoUrls, flushQueueForUser, fetchCloudStateIfQueueEmpty]
  );

  useEffect(() => {
    if (session?.user?.id) {
      void loadWardrobeData(session.user.id);
    } else {
      piecesRef.current = [];
      looksRef.current = [];
      historyRef.current = [];
      userStateRef.current = EMPTY_STATE;
      setPieces([]);
      setLooks([]);
      setHistory([]);
      setPhotoUrls({});
      setPendingSyncCount(0);
    }
  }, [session?.user?.id, loadWardrobeData]);

  // Online / Offline listener — automatically flush pending queue on reconnect
  useEffect(() => {
    const onOnline = () => {
      setIsOnline(true);
      const uid = session?.user?.id;
      if (uid) {
        void flushQueueForUser(uid, { notifySuccess: true, refreshAfter: true });
      }
    };
    const onOffline = () => setIsOnline(false);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, [session?.user?.id, flushQueueForUser]);

  // Auto-refresh missing/expired remote URLs if tab returns after 45 min
  useEffect(() => {
    function onVis() {
      if (
        document.visibilityState === "visible" &&
        navigator.onLine &&
        pieces.length > 0 &&
        Date.now() - signedAtRef.current > 45 * 60 * 1000
      ) {
        void syncPhotosWithCache(pieces);
      }
    }
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, [pieces, syncPhotosWithCache]);

  // Fetch Pelotas live weather + 7-day forecast
  const fetchWeather = useCallback(async () => {
    try {
      const url = `https://api.open-meteo.com/v1/forecast?latitude=${PERFIL.lat}&longitude=${PERFIL.lon}&current=temperature_2m,apparent_temperature,precipitation,weather_code,wind_speed_10m&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max&forecast_days=7&timezone=America%2FSao_Paulo`;
      const res = await fetch(url);
      if (!res.ok) throw new Error();
      const data = await res.json();
      const cur = data.current;
      const t = Math.round(cur.temperature_2m);
      const feels = Math.round(cur.apparent_temperature);
      const wind = Math.round(cur.wind_speed_10m);
      const isRain =
        (cur.precipitation || 0) > 0.2 ||
        [51, 53, 55, 61, 63, 65, 80, 81, 82, 95].includes(cur.weather_code);

      if (data.daily?.time) {
        const daily: ForecastDay[] = data.daily.time.map((dateStr: string, i: number) => {
          const min = Math.round(data.daily.temperature_2m_min[i]);
          const max = Math.round(data.daily.temperature_2m_max[i]);
          const rainP = Math.round(data.daily.precipitation_probability_max[i] || 0);
          const avg = (min + max) / 2;
          return {
            dateStr,
            min,
            max,
            rainP,
            weather: avg >= 24 ? "calor" : avg < 17 ? "frio" : "ameno",
            rain: rainP >= 55,
          };
        });
        setForecastDaily(daily);
        setLiveSummary(
          `Sensação ${feels}°C · Vento ${wind} km/h · Hoje ${daily[0]?.min}°/${daily[0]?.max}° (${daily[0]?.rainP}% chuva)`
        );
      } else {
        setLiveSummary(`Sensação ${feels}°C · Vento ${wind} km/h`);
      }

      setLiveTemp(`${t}°C`);
      setWeather(feels >= 25 ? "calor" : feels < 17 ? "frio" : "ameno");
      setRain(isRain);
    } catch {
      setLiveTemp("Offline");
      setLiveSummary("Escolha o clima manualmente.");
    }
  }, []);

  useEffect(() => {
    fetchWeather();
  }, [fetchWeather]);

  // Run mutations with queue + keep pending count updated
  const runWrite = useCallback(
    async (uid: string, mutations: PendingMutationInput[]): Promise<MutationResult> => {
      const res = await executeMutationsWithQueue(uid, mutations);
      setPendingSyncCount(res.pendingCount);
      return res;
    },
    []
  );

  // Persist user_state helper (offline-queued + rollback on Supabase refusal)
  const patchUserState = useCallback(
    async (patch: Partial<UserState>): Promise<MutationResult> => {
      if (!session?.user?.id) {
        return { ok: false, queued: false, pendingCount: 0, errorMessage: "Sessão expirada." };
      }
      const uid = session.user.id;
      const prev = userStateRef.current;
      const next: UserState = { ...prev, ...patch, user_id: uid };
      userStateRef.current = next;
      setUserState(next);
      persistSnapshotNow(uid, { userState: next });

      const res = await runWrite(uid, [
        {
          uid,
          table: "user_state",
          operation: "upsert",
          onConflict: "user_id",
          data: buildUserStateRow(uid, next),
        },
      ]);

      if (!res.ok) {
        userStateRef.current = prev;
        setUserState(prev);
        persistSnapshotNow(uid, { userState: prev });
        notify("Erro ao salvar preferências: " + (res.errorMessage || "tente novamente."));
      }
      return res;
    },
    [session?.user?.id, persistSnapshotNow, runWrite, notify]
  );

  // Piece mutation helper (offline-queued + rollback on Supabase refusal)
  const savePiecePatch = useCallback(
    async (
      id: string,
      patch: Partial<Piece>,
      opts?: { silentOfflineToast?: boolean }
    ): Promise<MutationResult> => {
      if (!session?.user?.id) {
        return { ok: false, queued: false, pendingCount: 0, errorMessage: "Sessão expirada." };
      }
      const uid = session.user.id;
      const prevPieces = piecesRef.current;
      const nowIso = new Date().toISOString();
      const nextPieces = prevPieces.map((p) =>
        p.id === id ? { ...p, ...patch, updated_at: nowIso } : p
      );
      piecesRef.current = nextPieces;
      setPieces(nextPieces);
      await persistSnapshotNow(uid, { pieces: nextPieces });

      const res = await runWrite(uid, [
        {
          uid,
          table: "pieces",
          operation: "update",
          filters: [
            { col: "user_id", op: "eq", val: uid },
            { col: "id", op: "eq", val: id },
          ],
          data: { ...patch, updated_at: nowIso },
        },
      ]);

      if (!res.ok) {
        piecesRef.current = prevPieces;
        setPieces(prevPieces);
        persistSnapshotNow(uid, { pieces: prevPieces });
        notify("Erro ao salvar alteração: " + (res.errorMessage || "recusado pelo servidor."));
      } else if (res.queued && !opts?.silentOfflineToast) {
        notify(`Alteração em ${id} salva na fila offline (${res.pendingCount} pendentes).`);
      }
      return res;
    },
    [session?.user?.id, persistSnapshotNow, runWrite, notify]
  );

  const uploadPiecePhoto = useCallback(
    async (id: string, blob: Blob, fitMode?: FitMode) => {
      if (!session?.user?.id) return;
      if (!navigator.onLine) {
        notify("Sem internet: o envio de novas fotos exige conexão.");
        return;
      }
      const uid = session.user.id;
      const ext = blob.type === "image/webp" ? "webp" : blob.type === "image/png" ? "png" : "jpg";
      const contentType =
        ext === "webp" ? "image/webp" : ext === "png" ? "image/png" : "image/jpeg";
      const path = `${uid}/${id}.${ext}`;
      const cur = piecesRef.current.find((p) => p.id === id);
      const nextVer = (cur?.photo_version || 1) + 1;

      const { error: upErr } = await supabase.storage
        .from(PHOTO_BUCKET)
        .upload(path, blob, { contentType, upsert: true });
      if (upErr) {
        notify("Erro no upload da foto: " + upErr.message);
        return;
      }

      const patch: Partial<Piece> = {
        photo_path: path,
        photo_version: nextVer,
        ...(fitMode ? { fit_mode: fitMode } : {}),
      };
      const res = await savePiecePatch(id, patch);
      if (!res.ok) return;

      const cacheKey = photoCacheKey({ photo_path: path, photo_version: nextVer });
      if (cacheKey) {
        const localUrl = await putCachedPhoto(id, cacheKey, blob);
        mergePhotoUrls({ [id]: localUrl });
        const st = await getPhotoCacheStats();
        setOfflineCacheStatus((prev) => ({
          ...prev,
          cached: Math.max(prev.cached, st.count),
          bytes: st.bytes,
        }));
      }
    },
    [session?.user?.id, savePiecePatch, mergePhotoUrls, notify]
  );

  const batchUploadPhotosById = useCallback(
    async (files: File[]) => {
      if (!session?.user?.id) return;
      if (!navigator.onLine) {
        notify("Sem internet: o envio de fotos exige conexão.");
        return;
      }
      const pieceIds = new Set(piecesRef.current.map((p) => p.id.toUpperCase()));
      const matched: { id: string; file: File }[] = [];
      for (const file of files) {
        const m = file.name.toUpperCase().match(/\b([CMPBSA]\d{2})\b/);
        if (m && pieceIds.has(m[1])) {
          matched.push({ id: m[1], file });
        }
      }
      if (matched.length === 0) {
        notify("Nenhum arquivo com código de peça (ex.: C54.webp, P15.webp) encontrado.");
        return;
      }
      notify(`Enviando ${matched.length} foto(s) em lote…`);
      let okCount = 0;
      for (const item of matched) {
        const isWebp = /\.webp$/i.test(item.file.name) || item.file.type === "image/webp";
        const isPng = /\.png$/i.test(item.file.name) || item.file.type === "image/png";
        const mime = isWebp ? "image/webp" : isPng ? "image/png" : "image/jpeg";
        const blob = item.file.type === mime ? item.file : new Blob([item.file], { type: mime });
        await uploadPiecePhoto(item.id, blob, isWebp || isPng ? "contain" : "auto");
        okCount++;
      }
      notify(`${okCount} foto(s) enviadas e sincronizadas com celular e TV!`);
    },
    [session?.user?.id, uploadPiecePhoto, notify]
  );

  const createNewPiece = useCallback(
    async (payload: {
      prefix: "C" | "M" | "P" | "B" | "S" | "A";
      cat: string;
      name: string;
      color: string;
      fam: string;
      hex: string;
      pat: string;
      form: number;
      est: Season;
      can_layer: boolean;
      photoBlob: Blob | null;
    }) => {
      if (!session?.user?.id) return;
      const uid = session.user.id;
      const existingNums = piecesRef.current
        .filter((p) => p.id.startsWith(payload.prefix))
        .map((p) => parseInt(p.id.slice(1), 10))
        .filter((n) => !Number.isNaN(n));
      const nextNum = (existingNums.length ? Math.max(...existingNums) : 0) + 1;
      const newId = `${payload.prefix}${String(nextNum).padStart(2, "0")}`;

      let photoPath: string | null = null;
      let isCutout = false;
      if (payload.photoBlob) {
        if (!navigator.onLine) {
          notify("Sem internet: o cadastro com foto exige conexão.");
          return;
        }
        const ext =
          payload.photoBlob.type === "image/webp"
            ? "webp"
            : payload.photoBlob.type === "image/png"
              ? "png"
              : "jpg";
        isCutout = ext === "webp" || ext === "png";
        const contentType =
          ext === "webp" ? "image/webp" : ext === "png" ? "image/png" : "image/jpeg";
        photoPath = `${uid}/${newId}.${ext}`;
        const { error: upErr } = await supabase.storage
          .from(PHOTO_BUCKET)
          .upload(photoPath, payload.photoBlob, { contentType, upsert: true });
        if (upErr) {
          notify("Erro ao enviar foto: " + upErr.message);
          return;
        }
      }

      const newPiece: Piece = {
        user_id: uid,
        id: newId,
        cat: payload.cat,
        subcat: "",
        name: payload.name,
        color: payload.color,
        fam: payload.fam,
        pat: payload.pat,
        form: payload.form,
        est: payload.est,
        decisao: "Manter",
        estado: "Novo",
        melhor_uso: "",
        obs: "",
        hex: payload.hex,
        photo_path: photoPath,
        photo_version: 1,
        fit_mode: isCutout || /^[SA]/.test(newId) ? "contain" : "auto",
        video_flag: "auto",
        can_layer: payload.can_layer,
        personal_note: "",
        is_favorite: false,
        in_laundry: false,
        wear_count: 0,
      };

      const prevPieces = piecesRef.current;
      const nextPieces = [...prevPieces, newPiece];
      piecesRef.current = nextPieces;
      setPieces(nextPieces);
      await persistSnapshotNow(uid, { pieces: nextPieces });

      const res = await runWrite(uid, [
        {
          uid,
          table: "pieces",
          operation: "upsert",
          onConflict: "user_id,id",
          data: newPiece as unknown as Record<string, unknown>,
        },
      ]);
      if (!res.ok) {
        piecesRef.current = prevPieces;
        setPieces(prevPieces);
        persistSnapshotNow(uid, { pieces: prevPieces });
        notify("Erro ao criar peça: " + (res.errorMessage || "recusado pelo servidor."));
        return;
      }

      if (photoPath && payload.photoBlob) {
        const key = photoCacheKey({ photo_path: photoPath, photo_version: 1 });
        if (key) {
          const url = await putCachedPhoto(newId, key, payload.photoBlob);
          mergePhotoUrls({ [newId]: url });
        }
      }
      notify(
        res.queued
          ? `Peça ${newId} salva offline (${res.pendingCount} pendentes).`
          : `Peça ${newId} adicionada ao armário!`
      );
    },
    [session?.user?.id, persistSnapshotNow, runWrite, mergePhotoUrls, notify]
  );

  // Lookbook CRUD (offline-queued + rollback on refusal)
  const handleSaveLook = useCallback(
    async (look: Omit<Look, "user_id">) => {
      if (!session?.user?.id) return;
      const uid = session.user.id;
      const prevLooks = looksRef.current;

      if (typeof look.id === "number") {
        const nextLooks = prevLooks.map((l) => (l.id === look.id ? { ...l, ...look } : l));
        looksRef.current = nextLooks;
        setLooks(nextLooks);
        persistSnapshotNow(uid, { looks: nextLooks });

        const res = await runWrite(uid, [
          {
            uid,
            table: "looks",
            operation: "update",
            filters: [
              { col: "user_id", op: "eq", val: uid },
              { col: "id", op: "eq", val: look.id },
            ],
            data: {
              titulo: look.titulo || "",
              contexto: look.contexto,
              cima: look.cima,
              baixo: look.baixo,
              camada: look.camada,
              calcado: look.calcado,
              motivo: look.motivo,
            },
          },
        ]);
        if (!res.ok) {
          looksRef.current = prevLooks;
          setLooks(prevLooks);
          persistSnapshotNow(uid, { looks: prevLooks });
          notify("Erro ao atualizar look: " + (res.errorMessage || "recusado pelo servidor."));
          return;
        }
        notify(
          res.queued
            ? `Look atualizado offline (${res.pendingCount} pendentes).`
            : "Look atualizado no Lookbook!"
        );
      } else {
        const insertPayload = {
          user_id: uid,
          titulo: look.titulo || "",
          contexto: look.contexto,
          cima: look.cima,
          baixo: look.baixo,
          camada: look.camada,
          calcado: look.calcado,
          motivo: look.motivo,
        };

        const existingPending = await countPendingMutations(uid);
        if (!navigator.onLine || existingPending > 0) {
          const tempLook: Look = { ...insertPayload, id: -Date.now() };
          const nextLooks = [tempLook, ...prevLooks];
          looksRef.current = nextLooks;
          setLooks(nextLooks);
          persistSnapshotNow(uid, { looks: nextLooks });
          const pendingCount = await enqueuePendingMutations([
            { uid, table: "looks", operation: "insert", data: insertPayload },
          ]);
          setPendingSyncCount(pendingCount);
          notify(`Look salvo offline (${pendingCount} pendentes).`);
          return;
        }

        const { data, error, status } = await supabase
          .from("looks")
          .insert(insertPayload)
          .select()
          .single();

        if (error) {
          if (isNetworkFailure(error, status)) {
            const tempLook: Look = { ...insertPayload, id: -Date.now() };
            const nextLooks = [tempLook, ...prevLooks];
            looksRef.current = nextLooks;
            setLooks(nextLooks);
            persistSnapshotNow(uid, { looks: nextLooks });
            const pendingCount = await enqueuePendingMutations([
              { uid, table: "looks", operation: "insert", data: insertPayload },
            ]);
            setPendingSyncCount(pendingCount);
            notify(`Look salvo offline (${pendingCount} pendentes).`);
            return;
          }
          notify("Erro ao salvar look: " + error.message);
          return;
        }

        if (data) {
          const nextLooks = [data as Look, ...prevLooks];
          looksRef.current = nextLooks;
          setLooks(nextLooks);
          persistSnapshotNow(uid, { looks: nextLooks });
        }
        notify("Look salvo no Lookbook!");
      }
    },
    [session?.user?.id, persistSnapshotNow, runWrite, notify]
  );

  const handleDeleteLook = useCallback(
    async (id: number) => {
      if (!session?.user?.id) return;
      const uid = session.user.id;
      const prevLooks = looksRef.current;
      const nextLooks = prevLooks.filter((l) => l.id !== id);
      looksRef.current = nextLooks;
      setLooks(nextLooks);
      persistSnapshotNow(uid, { looks: nextLooks });

      const res = await runWrite(uid, [
        {
          uid,
          table: "looks",
          operation: "delete",
          filters: [
            { col: "user_id", op: "eq", val: uid },
            { col: "id", op: "eq", val: id },
          ],
        },
      ]);
      if (!res.ok) {
        looksRef.current = prevLooks;
        setLooks(prevLooks);
        persistSnapshotNow(uid, { looks: prevLooks });
        notify("Erro ao remover look: " + (res.errorMessage || "recusado pelo servidor."));
        return;
      }
      notify(
        res.queued
          ? `Remoção salva offline (${res.pendingCount} pendentes).`
          : "Look removido do Lookbook."
      );
    },
    [session?.user?.id, persistSnapshotNow, runWrite, notify]
  );

  // Toggle laundry with automatic wear_since_wash reset when cleaned (atomic error handling & queue)
  const handleToggleLaundry = useCallback(
    async (id: string, inLaundry: boolean) => {
      if (!session?.user?.id) return;
      const uid = session.user.id;
      const prevPieces = piecesRef.current;
      const prevUserState = userStateRef.current;
      const nowIso = new Date().toISOString();

      const nextPieces = prevPieces.map((p) =>
        p.id === id ? { ...p, in_laundry: inLaundry, updated_at: nowIso } : p
      );
      const shouldResetWear = !inLaundry && Boolean(prevUserState.wear_since_wash[id]);
      let nextUserState = prevUserState;
      if (shouldResetWear) {
        const nextMap = { ...prevUserState.wear_since_wash };
        delete nextMap[id];
        nextUserState = { ...prevUserState, wear_since_wash: nextMap, user_id: uid };
      }

      piecesRef.current = nextPieces;
      userStateRef.current = nextUserState;
      setPieces(nextPieces);
      if (shouldResetWear) setUserState(nextUserState);
      persistSnapshotNow(uid, { pieces: nextPieces, userState: nextUserState });

      const mutations: PendingMutationInput[] = [
        {
          uid,
          table: "pieces",
          operation: "update",
          filters: [
            { col: "user_id", op: "eq", val: uid },
            { col: "id", op: "eq", val: id },
          ],
          data: { in_laundry: inLaundry, updated_at: nowIso },
        },
      ];
      if (shouldResetWear) {
        mutations.push({
          uid,
          table: "user_state",
          operation: "upsert",
          onConflict: "user_id",
          data: buildUserStateRow(uid, nextUserState),
        });
      }

      const res = await runWrite(uid, mutations);
      if (!res.ok) {
        piecesRef.current = prevPieces;
        userStateRef.current = prevUserState;
        setPieces(prevPieces);
        setUserState(prevUserState);
        persistSnapshotNow(uid, { pieces: prevPieces, userState: prevUserState });
        notify("Erro ao atualizar cesto: " + (res.errorMessage || "recusado pelo servidor."));
        return;
      }

      const baseMsg = inLaundry ? `${id} foi para o cesto.` : `${id} voltou limpo!`;
      notify(res.queued ? `${baseMsg} (pendente offline)` : baseMsg);
    },
    [session?.user?.id, persistSnapshotNow, runWrite, notify]
  );

  // Mark worn: client UUID + upsert wear_history + full 4-piece Undo + offline queue + error rollback
  const handleMarkWorn = useCallback(
    async (rec: OutfitRec, ctxLabel: string) => {
      if (!session?.user?.id) return;
      const uid = session.user.id;
      const prevPieces = piecesRef.current;
      const prevHistory = historyRef.current;
      const prevUserState = userStateRef.current;

      const involvedIds = [rec.t.id, rec.layer?.id, rec.b.id, rec.s.id].filter(Boolean) as string[];
      const prevPieceSnapshots = involvedIds.map((id) => {
        const p = prevPieces.find((x) => x.id === id);
        return {
          id,
          wear_count: p?.wear_count ?? 0,
          in_laundry: Boolean(p?.in_laundry),
        };
      });

      const prevWearMap = { ...prevUserState.wear_since_wash };
      const nextWearMap = { ...prevWearMap };

      // Base top goes straight to laundry if max == 1, otherwise increments
      const topMax = maxWearsBeforeWash(rec.t) ?? 1;
      const topToLaundry = topMax <= 1;
      if (topToLaundry) {
        delete nextWearMap[rec.t.id];
      } else {
        nextWearMap[rec.t.id] = (nextWearMap[rec.t.id] || 0) + 1;
      }

      // Reusable bottom & layer increment wear_since_wash
      const dueForWash: { piece: Piece; cur: number; max: number }[] = [];
      const bMax = maxWearsBeforeWash(rec.b);
      if (bMax && bMax > 1) {
        const nextVal = (nextWearMap[rec.b.id] || 0) + 1;
        nextWearMap[rec.b.id] = nextVal;
        if (nextVal >= bMax) dueForWash.push({ piece: rec.b, cur: nextVal, max: bMax });
      }
      if (rec.layer) {
        const lMax = maxWearsBeforeWash(rec.layer, true);
        if (lMax && lMax > 1) {
          const nextVal = (nextWearMap[rec.layer.id] || 0) + 1;
          nextWearMap[rec.layer.id] = nextVal;
          if (nextVal >= lMax) dueForWash.push({ piece: rec.layer, cur: nextVal, max: lMax });
        }
      }

      const entryId = generateUuid();
      const nowIso = new Date().toISOString();
      const newEntry: WearEntry = {
        id: entryId,
        user_id: uid,
        worn_at: nowIso,
        ctx: ctxLabel,
        top_id: rec.t.id,
        layer_id: rec.layer?.id || null,
        bottom_id: rec.b.id,
        shoe_id: rec.s.id,
      };

      const nextHistory = [newEntry, ...prevHistory];
      const nextUserState: UserState = {
        ...prevUserState,
        wear_since_wash: nextWearMap,
        user_id: uid,
      };
      const snapById = new Map(prevPieceSnapshots.map((s) => [s.id, s]));
      const nextPieces = prevPieces.map((p) => {
        const snap = snapById.get(p.id);
        if (!snap) return p;
        return {
          ...p,
          wear_count: snap.wear_count + 1,
          in_laundry: p.id === rec.t.id && topToLaundry ? true : snap.in_laundry,
          updated_at: nowIso,
        };
      });

      // Optimistic local state + immediate IndexedDB snapshot
      historyRef.current = nextHistory;
      piecesRef.current = nextPieces;
      userStateRef.current = nextUserState;
      setHistory(nextHistory);
      setPieces(nextPieces);
      setUserState(nextUserState);
      await persistSnapshotNow(uid, {
        pieces: nextPieces,
        history: nextHistory,
        userState: nextUserState,
      });

      const mutations: PendingMutationInput[] = [
        {
          uid,
          table: "wear_history",
          operation: "upsert",
          onConflict: "id",
          data: newEntry as unknown as Record<string, unknown>,
        },
        {
          uid,
          table: "user_state",
          operation: "upsert",
          onConflict: "user_id",
          data: buildUserStateRow(uid, nextUserState),
        },
        ...prevPieceSnapshots.map((snap): PendingMutationInput => ({
          uid,
          table: "pieces",
          operation: "update",
          filters: [
            { col: "user_id", op: "eq", val: uid },
            { col: "id", op: "eq", val: snap.id },
          ],
          data: {
            wear_count: snap.wear_count + 1,
            ...(snap.id === rec.t.id && topToLaundry ? { in_laundry: true } : {}),
            updated_at: nowIso,
          },
        })),
      ];

      const res = await runWrite(uid, mutations);
      if (!res.ok) {
        // Supabase refused: roll back UI state completely and show error toast
        historyRef.current = prevHistory;
        piecesRef.current = prevPieces;
        userStateRef.current = prevUserState;
        setHistory(prevHistory);
        setPieces(prevPieces);
        setUserState(prevUserState);
        persistSnapshotNow(uid, {
          pieces: prevPieces,
          history: prevHistory,
          userState: prevUserState,
        });
        notify("Erro ao registrar uso: " + (res.errorMessage || "recusado pelo servidor."));
        return;
      }

      const firstDue = dueForWash[0];
      const baseMsg = firstDue
        ? `Registrado! ${rec.t.id} no cesto · ${firstDue.piece.id} atingiu ${firstDue.cur}/${firstDue.max} usos.`
        : topToLaundry
          ? `Registrado! ${rec.t.id} foi para o cesto.`
          : `Registrado! Usos atualizados.`;
      const msg = res.queued ? `${baseMsg} (pendente offline)` : baseMsg;

      const washAction = firstDue
        ? {
            label: `Lavar ${firstDue.piece.id}`,
            onClick: () => {
              void handleToggleLaundry(firstDue.piece.id, true);
            },
          }
        : undefined;

      notify(
        msg,
        async () => {
          const beforeUndoHistory = historyRef.current;
          const beforeUndoPieces = piecesRef.current;
          const beforeUndoState = userStateRef.current;
          const undoIso = new Date().toISOString();

          const undoneHistory = beforeUndoHistory.filter((h) => h.id !== entryId);
          const undoneState: UserState = {
            ...beforeUndoState,
            wear_since_wash: prevWearMap,
            user_id: uid,
          };
          const undonePieces = beforeUndoPieces.map((p) => {
            const snap = snapById.get(p.id);
            if (!snap) return p;
            return {
              ...p,
              wear_count: snap.wear_count,
              in_laundry: snap.in_laundry,
              updated_at: undoIso,
            };
          });

          historyRef.current = undoneHistory;
          piecesRef.current = undonePieces;
          userStateRef.current = undoneState;
          setHistory(undoneHistory);
          setPieces(undonePieces);
          setUserState(undoneState);
          persistSnapshotNow(uid, {
            pieces: undonePieces,
            history: undoneHistory,
            userState: undoneState,
          });

          // Restore wear_history, user_state, AND all 4 pieces (t, layer, b, s) in Supabase
          const undoMutations: PendingMutationInput[] = [
            {
              uid,
              table: "wear_history",
              operation: "delete",
              filters: [
                { col: "user_id", op: "eq", val: uid },
                { col: "id", op: "eq", val: entryId },
              ],
            },
            {
              uid,
              table: "user_state",
              operation: "upsert",
              onConflict: "user_id",
              data: buildUserStateRow(uid, undoneState),
            },
            ...prevPieceSnapshots.map((snap): PendingMutationInput => ({
              uid,
              table: "pieces",
              operation: "update",
              filters: [
                { col: "user_id", op: "eq", val: uid },
                { col: "id", op: "eq", val: snap.id },
              ],
              data: {
                wear_count: snap.wear_count,
                in_laundry: snap.in_laundry,
                updated_at: undoIso,
              },
            })),
          ];

          const undoRes = await runWrite(uid, undoMutations);
          if (!undoRes.ok) {
            historyRef.current = beforeUndoHistory;
            piecesRef.current = beforeUndoPieces;
            userStateRef.current = beforeUndoState;
            setHistory(beforeUndoHistory);
            setPieces(beforeUndoPieces);
            setUserState(beforeUndoState);
            persistSnapshotNow(uid, {
              pieces: beforeUndoPieces,
              history: beforeUndoHistory,
              userState: beforeUndoState,
            });
            notify("Erro ao desfazer registro: " + (undoRes.errorMessage || "tente novamente."));
            return;
          }
          notify(
            undoRes.queued
              ? "Registro desfeito localmente (pendente offline)."
              : "Registro desfeito!"
          );
        },
        washAction
      );
    },
    [session?.user?.id, persistSnapshotNow, runWrite, handleToggleLaundry, notify]
  );

  const openLookCard = useCallback(
    async (rec: OutfitRec, subtitle: string, kicker: string) => {
      const items = [
        { label: "Base", piece: rec.t },
        ...(rec.layer ? [{ label: "2ª Camada", piece: rec.layer }] : []),
        { label: "Baixo", piece: rec.b },
        { label: "Calçado", piece: rec.s },
      ];
      const rendered = await renderEditorialLookCard({
        kicker,
        title: rec.title,
        subtitle,
        items,
        photoUrls,
        beltText: rec.ev.belt.label,
        tipText: rec.tip || rec.ev.notes[0] || "",
      });
      setCardPreview(rendered);
    },
    [photoUrls]
  );

  useEffect(() => {
    return () => disconnectTvCastChannel();
  }, []);

  const handleCastLookToTv = useCallback(
    async (rec: OutfitRec, source: "hoje" | "montador", kicker?: string) => {
      const uid = session?.user?.id;
      if (!uid) return;
      if (!isOnline) {
        notify("Sem internet para projetar na TV.");
        return;
      }
      const res = await sendTvCast(uid, {
        version: 1,
        kind: "look",
        sentAt: Date.now(),
        source,
        title: rec.title,
        kicker: kicker || `PROJETADO DO CELULAR · ${source.toUpperCase()}`,
        subtitle: rec.tip || rec.ev.notes[0] || "",
        look: {
          T: rec.t.id,
          L: rec.layer?.id || null,
          B: rec.b.id,
          S: rec.s.id,
        },
      });
      if (!res.ok) {
        notify("Erro ao projetar na TV: " + (res.error || "tente novamente."));
        return;
      }
      notify(`Look enviado para a TV: ${rec.title}`);
    },
    [session?.user?.id, isOnline, notify]
  );

  const handleCastABToTv = useCallback(
    async (a: SavedFavoriteLook, b: SavedFavoriteLook, silent = false) => {
      const uid = session?.user?.id;
      if (!uid) return;
      if (!isOnline) {
        if (!silent) notify("Sem internet para espelhar na TV.");
        return;
      }
      const res = await sendTvCast(uid, {
        version: 1,
        kind: "ab",
        sentAt: Date.now(),
        source: "montador",
        lookA: { T: a.T, L: a.L, B: a.B, S: a.S },
        lookB: { T: b.T, L: b.L, B: b.B, S: b.S },
      });
      if (!res.ok) {
        if (!silent) notify("Erro ao espelhar A/B na TV: " + (res.error || "tente novamente."));
        return;
      }
      if (!silent) notify("Comparador A/B espelhado ao vivo na TV Samsung!");
    },
    [session?.user?.id, isOnline, notify]
  );

  const handleClearTvCast = useCallback(async () => {
    const uid = session?.user?.id;
    if (!uid || !isOnline) return;
    await sendTvCast(uid, { version: 1, kind: "clear", sentAt: Date.now() });
    notify("Espelhamento na TV encerrado.");
  }, [session?.user?.id, isOnline, notify]);

  const handleCastLookbookToTv = useCallback(
    async (look: Look, title: string, layerId: string | null) => {
      const uid = session?.user?.id;
      if (!uid) return;
      if (!isOnline) {
        notify("Sem internet para projetar na TV.");
        return;
      }
      const res = await sendTvCast(uid, {
        version: 1,
        kind: "look",
        sentAt: Date.now(),
        source: "lookbook",
        title,
        kicker: `LOOKBOOK · ${look.contexto || "ACERVO"}`,
        subtitle: look.motivo || look.camada || "",
        contexto: look.contexto,
        look: {
          T: look.cima,
          L: layerId,
          B: look.baixo,
          S: look.calcado,
        },
      });
      if (!res.ok) {
        notify("Erro ao projetar look na TV: " + (res.error || "tente novamente."));
        return;
      }
      notify(`Lookbook enviado para a TV: ${title}`);
    },
    [session?.user?.id, isOnline, notify]
  );

  const recentIds = useMemo(() => {
    const s = new Set<string>();
    history.slice(0, 4).forEach((h) => {
      [h.top_id, h.layer_id, h.bottom_id].filter(Boolean).forEach((id) => s.add(id as string));
    });
    return Array.from(s);
  }, [history]);

  const combosCount = useMemo(() => countValidCombinations(pieces), [pieces]);
  const laundryCount = useMemo(() => pieces.filter((p) => p.in_laundry).length, [pieces]);
  const inspectedPiece = useMemo(
    () => (inspectId ? pieces.find((p) => p.id === inspectId) || null : null),
    [inspectId, pieces]
  );

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--bg)] text-sm text-[var(--ink-2)]">
        Carregando…
      </div>
    );
  }

  if (!session) {
    return <LoginScreen />;
  }

  return (
    <>
      <AppShell
        activeTab={activeTab}
        onTabChange={switchTab}
        laundryCount={laundryCount}
        piecesCount={pieces.length}
        combosCount={combosCount}
        theme={userState.theme}
        isOnline={isOnline}
        userEmail={session.user.email || ""}
        pendingSyncCount={pendingSyncCount}
        syncingPending={syncingPending}
        onSyncPending={() => {
          if (session.user.id) {
            void flushQueueForUser(session.user.id, { notifySuccess: true, refreshAfter: true });
          }
        }}
        offlineCacheStatus={offlineCacheStatus}
        onResyncOfflineCache={() => {
          void syncPhotosWithCache(pieces, true);
          notify("Atualizando cache offline das fotos…");
        }}
        onClearOfflineCache={async () => {
          await clearOfflinePhotoCache();
          setOfflineCacheStatus((prev) => ({ ...prev, cached: 0, bytes: 0 }));
          notify("Cache local de fotos limpo.");
        }}
        onToggleTheme={() => {
          void patchUserState({ theme: userState.theme === "dark" ? "light" : "dark" });
        }}
        onOpenNewPiece={() => {
          setNewPiecePrefill(null);
          setNewPieceOpen(true);
        }}
        onBatchUploadPhotos={batchUploadPhotosById}
        pieces={pieces}
        looks={looks}
        history={history}
        userState={userState}
        onNotify={(m) => notify(m)}
      >
        {dataLoading && pieces.length === 0 ? (
          <div className="studio-card p-10 text-center text-sm text-[var(--ink-2)]">
            Sincronizando seu armário na nuvem…
          </div>
        ) : (
          <Suspense fallback={<ViewFallback />}>
            {activeTab === "hoje" && (
              <TodayView
                pieces={pieces}
                photoUrls={photoUrls}
                recentIds={recentIds}
                weather={weather}
                rain={rain}
                liveTemp={liveTemp}
                liveSummary={liveSummary}
                todayForecast={forecastDaily[0] || null}
                anchorId={todayAnchorId}
                onChangeAnchor={setTodayAnchorId}
                onOpenAnchorPicker={() => setAnchorPickerOpen(true)}
                onChangeWeather={setWeather}
                onToggleRain={() => setRain((r) => !r)}
                onRefreshWeather={fetchWeather}
                onMarkWorn={handleMarkWorn}
                onSaveToLookbook={(draft) => setSaveLookDraft(draft)}
                onEditInBuilder={(rec) => {
                  openBuilderWithPreset({
                    T: rec.t.id,
                    L: rec.layer?.id || null,
                    B: rec.b.id,
                    S: rec.s.id,
                  });
                }}
                onOpenCard={openLookCard}
                onCastToTv={(rec, ctxLabel) =>
                  void handleCastLookToTv(rec, "hoje", `HOJE · ${ctxLabel.toUpperCase()} · DO CELULAR`)
                }
                onInspectPiece={setInspectId}
                onNotify={(m) => notify(m)}
              />
            )}

            {activeTab === "montar" && (
              <BuilderView
                pieces={pieces}
                photoUrls={photoUrls}
                favorites={userState.favorites}
                initialRequest={builderRequest}
                onMarkWorn={handleMarkWorn}
                onSaveToLookbook={(draft) => setSaveLookDraft(draft)}
                onDeleteFavorite={(idx) => {
                  void patchUserState({
                    favorites: userState.favorites.filter((_, i) => i !== idx),
                  });
                }}
                onOpenCard={openLookCard}
                onCastLookToTv={(rec, kicker) => void handleCastLookToTv(rec, "montador", kicker)}
                onCastABToTv={(a, b, silent) => void handleCastABToTv(a, b, silent)}
                onClearTvCast={() => void handleClearTvCast()}
                onInspectPiece={setInspectId}
                onNotify={(m) => notify(m)}
              />
            )}

            {activeTab === "semana" && (
              <WeekPackView
                pieces={pieces}
                photoUrls={photoUrls}
                weekConfig={userState.week_config}
                packChecked={userState.pack_checked}
                forecastDaily={forecastDaily}
                onUpdateWeekConfig={(next: WeekDayConfig[]) => {
                  void patchUserState({ week_config: next });
                }}
                onUpdatePackChecked={(next) => {
                  void patchUserState({ pack_checked: next });
                }}
                onMarkWorn={handleMarkWorn}
                onEditInBuilder={(rec) => {
                  openBuilderWithPreset({
                    T: rec.t.id,
                    L: rec.layer?.id || null,
                    B: rec.b.id,
                    S: rec.s.id,
                  });
                }}
                onOpenCard={openLookCard}
                onInspectPiece={setInspectId}
                onNotify={(m) => notify(m)}
              />
            )}

            {activeTab === "cesto" && (
              <LaundryView
                pieces={pieces}
                photoUrls={photoUrls}
                history={history}
                wearSinceWash={userState.wear_since_wash}
                onToggleLaundry={handleToggleLaundry}
                onResetWearSinceWash={async (id) => {
                  const nextMap = { ...userStateRef.current.wear_since_wash };
                  delete nextMap[id];
                  const res = await patchUserState({ wear_since_wash: nextMap });
                  if (res.ok) {
                    notify(
                      res.queued
                        ? `Contador de ${id} zerado offline.`
                        : `Contador de usos de ${id} zerado.`
                    );
                  }
                }}
                onWashAll={async () => {
                  const uid = session.user.id;
                  const prevPieces = piecesRef.current;
                  const prevUserState = userStateRef.current;
                  const dirtyIds = new Set(prevPieces.filter((p) => p.in_laundry).map((p) => p.id));
                  if (dirtyIds.size === 0) return;

                  const nowIso = new Date().toISOString();
                  const nextPieces = prevPieces.map((p) =>
                    p.in_laundry ? { ...p, in_laundry: false, updated_at: nowIso } : p
                  );
                  const nextWear = { ...prevUserState.wear_since_wash };
                  dirtyIds.forEach((id) => delete nextWear[id]);
                  const nextUserState: UserState = {
                    ...prevUserState,
                    wear_since_wash: nextWear,
                    user_id: uid,
                  };

                  piecesRef.current = nextPieces;
                  userStateRef.current = nextUserState;
                  setPieces(nextPieces);
                  setUserState(nextUserState);
                  persistSnapshotNow(uid, { pieces: nextPieces, userState: nextUserState });

                  const res = await runWrite(uid, [
                    {
                      uid,
                      table: "user_state",
                      operation: "upsert",
                      onConflict: "user_id",
                      data: buildUserStateRow(uid, nextUserState),
                    },
                    {
                      uid,
                      table: "pieces",
                      operation: "update",
                      filters: [
                        { col: "user_id", op: "eq", val: uid },
                        { col: "in_laundry", op: "eq", val: true },
                      ],
                      data: { in_laundry: false, updated_at: nowIso },
                    },
                  ]);

                  if (!res.ok) {
                    piecesRef.current = prevPieces;
                    userStateRef.current = prevUserState;
                    setPieces(prevPieces);
                    setUserState(prevUserState);
                    persistSnapshotNow(uid, { pieces: prevPieces, userState: prevUserState });
                    notify("Erro ao esvaziar o cesto: " + (res.errorMessage || "tente novamente."));
                    return;
                  }

                  notify(
                    res.queued
                      ? "Cesto esvaziado localmente (pendente offline)."
                      : "Cesto esvaziado! Todas as peças disponíveis."
                  );
                }}
                onDeleteHistoryEntry={async (id) => {
                  const uid = session.user.id;
                  const prevHistory = historyRef.current;
                  const nextHistory = prevHistory.filter((h) => h.id !== id);
                  historyRef.current = nextHistory;
                  setHistory(nextHistory);
                  persistSnapshotNow(uid, { history: nextHistory });

                  const res = await runWrite(uid, [
                    {
                      uid,
                      table: "wear_history",
                      operation: "delete",
                      filters: [
                        { col: "user_id", op: "eq", val: uid },
                        { col: "id", op: "eq", val: id },
                      ],
                    },
                  ]);
                  if (!res.ok) {
                    historyRef.current = prevHistory;
                    setHistory(prevHistory);
                    persistSnapshotNow(uid, { history: prevHistory });
                    notify("Erro ao remover registro: " + (res.errorMessage || "tente novamente."));
                    return;
                  }
                  if (res.queued) notify("Remoção salva offline.");
                }}
                onClearHistory={async () => {
                  const uid = session.user.id;
                  const prevHistory = historyRef.current;
                  const prevPieces = piecesRef.current;
                  const prevUserState = userStateRef.current;
                  const nowIso = new Date().toISOString();

                  const nextPieces = prevPieces.map((p) => ({
                    ...p,
                    wear_count: 0,
                    updated_at: nowIso,
                  }));
                  const nextUserState: UserState = {
                    ...prevUserState,
                    wear_since_wash: {},
                    user_id: uid,
                  };

                  historyRef.current = [];
                  piecesRef.current = nextPieces;
                  userStateRef.current = nextUserState;
                  setHistory([]);
                  setPieces(nextPieces);
                  setUserState(nextUserState);
                  persistSnapshotNow(uid, {
                    pieces: nextPieces,
                    history: [],
                    userState: nextUserState,
                  });

                  const res = await runWrite(uid, [
                    {
                      uid,
                      table: "user_state",
                      operation: "upsert",
                      onConflict: "user_id",
                      data: buildUserStateRow(uid, nextUserState),
                    },
                    {
                      uid,
                      table: "wear_history",
                      operation: "delete",
                      filters: [{ col: "user_id", op: "eq", val: uid }],
                    },
                    {
                      uid,
                      table: "pieces",
                      operation: "update",
                      filters: [{ col: "user_id", op: "eq", val: uid }],
                      data: { wear_count: 0, updated_at: nowIso },
                    },
                  ]);

                  if (!res.ok) {
                    historyRef.current = prevHistory;
                    piecesRef.current = prevPieces;
                    userStateRef.current = prevUserState;
                    setHistory(prevHistory);
                    setPieces(prevPieces);
                    setUserState(prevUserState);
                    persistSnapshotNow(uid, {
                      pieces: prevPieces,
                      history: prevHistory,
                      userState: prevUserState,
                    });
                    notify("Erro ao limpar histórico: " + (res.errorMessage || "tente novamente."));
                    return;
                  }
                  notify(
                    res.queued
                      ? "Histórico limpo localmente (pendente offline)."
                      : "Histórico limpo."
                  );
                }}
                onLoadInBuilder={openBuilderWithPreset}
                onInspectPiece={setInspectId}
              />
            )}

            {activeTab === "acervo" && (
              <WardrobeView
                pieces={pieces}
                looks={looks}
                photoUrls={photoUrls}
                onInspectPiece={setInspectId}
                onStartBuilderWithPiece={(id) => openBuilderWithPiece(id)}
                onBatchUpdateDecision={async (ids, decisao: Decision) => {
                  const uid = session.user.id;
                  const prevPieces = piecesRef.current;
                  const nowIso = new Date().toISOString();
                  const nextPieces = prevPieces.map((p) =>
                    ids.includes(p.id) ? { ...p, decisao, updated_at: nowIso } : p
                  );
                  piecesRef.current = nextPieces;
                  setPieces(nextPieces);
                  persistSnapshotNow(uid, { pieces: nextPieces });

                  const res = await runWrite(uid, [
                    {
                      uid,
                      table: "pieces",
                      operation: "update",
                      filters: [
                        { col: "user_id", op: "eq", val: uid },
                        { col: "id", op: "in", val: ids },
                      ],
                      data: { decisao, updated_at: nowIso },
                    },
                  ]);
                  if (!res.ok) {
                    piecesRef.current = prevPieces;
                    setPieces(prevPieces);
                    persistSnapshotNow(uid, { pieces: prevPieces });
                    notify("Erro ao atualizar lote: " + (res.errorMessage || "tente novamente."));
                    return;
                  }
                  notify(
                    res.queued
                      ? `${ids.length} peças marcadas como ${decisao} (pendente offline).`
                      : `${ids.length} peças marcadas como ${decisao}.`
                  );
                }}
                onOpenNewPiece={() => {
                  setNewPiecePrefill(null);
                  setNewPieceOpen(true);
                }}
                onOpenRapidReview={() => setRapidOpen(true)}
                onOpenSaveLook={(draft) => setSaveLookDraft(draft)}
                onDeleteLook={handleDeleteLook}
                onMarkWorn={handleMarkWorn}
                onLoadInBuilder={openBuilderWithPreset}
                onOpenCard={openLookCard}
                onBatchUploadPhotos={batchUploadPhotosById}
                onCastLookbookToTv={(lk, title, layerId) => void handleCastLookbookToTv(lk, title, layerId)}
              />
            )}

            {activeTab === "compras" && (
              <ShoppingView
                pieces={pieces}
                photoUrls={photoUrls}
                bought={userState.bought}
                triageDone={userState.triage_done}
                onToggleBought={(id) => {
                  void patchUserState({
                    bought: { ...userStateRef.current.bought, [id]: !userStateRef.current.bought[id] },
                  });
                }}
                onToggleTriageDone={(id) => {
                  void patchUserState({
                    triage_done: {
                      ...userStateRef.current.triage_done,
                      [id]: !userStateRef.current.triage_done[id],
                    },
                  });
                }}
                onUpdatePiece={async (id, patch) => {
                  await savePiecePatch(id, patch);
                }}
                onInspectPiece={setInspectId}
                onAddGapToWardrobe={(prefill) => {
                  setNewPiecePrefill(prefill);
                  setNewPieceOpen(true);
                }}
                onOpenRapidReview={() => setRapidOpen(true)}
              />
            )}
          </Suspense>
        )}
      </AppShell>

      {/* Lazy-Loaded Modals */}
      <Suspense fallback={null}>
        {inspectedPiece && (
          <PieceStudioModal
            piece={inspectedPiece}
            pieces={pieces}
            photoUrls={photoUrls}
            onClose={() => setInspectId(null)}
            onSelectPiece={setInspectId}
            onSavePiece={(id, patch) => savePiecePatch(id, patch, { silentOfflineToast: true })}
            onUploadPhoto={uploadPiecePhoto}
            onUseAsAnchorToday={(id) => {
              setTodayAnchorId(id);
              switchTab("hoje");
              notify(`Montando looks de hoje em volta de ${id}!`);
            }}
            onUseInBuilder={(id, asLayer) => openBuilderWithPiece(id, Boolean(asLayer))}
            onPairInBuilder={(idA, idB) => openBuilderWithPair(idA, idB)}
            onNotify={(m) => notify(m)}
          />
        )}

        {newPieceOpen && (
          <NewPieceModal
            open={newPieceOpen}
            prefill={newPiecePrefill}
            onClose={() => setNewPieceOpen(false)}
            onCreate={createNewPiece}
          />
        )}

        {rapidOpen && (
          <RapidReviewModal
            open={rapidOpen}
            pieces={pieces}
            photoUrls={photoUrls}
            onClose={() => setRapidOpen(false)}
            onUpdatePiece={async (id, patch) => {
              await savePiecePatch(id, patch);
            }}
            onOpenStudio={(id) => setInspectId(id)}
          />
        )}

        {cardPreview && (
          <CardPreviewModal
            card={cardPreview}
            onClose={() => setCardPreview(null)}
            onNotify={(m) => notify(m)}
          />
        )}

        {saveLookDraft && (
          <SaveLookModal
            open={Boolean(saveLookDraft)}
            initial={saveLookDraft}
            pieces={pieces}
            photoUrls={photoUrls}
            onClose={() => setSaveLookDraft(null)}
            onSave={handleSaveLook}
          />
        )}

        {anchorPickerOpen && (
          <AnchorPickerModal
            open={anchorPickerOpen}
            pieces={pieces}
            photoUrls={photoUrls}
            selectedId={todayAnchorId}
            onSelect={(id) => setTodayAnchorId(id)}
            onClose={() => setAnchorPickerOpen(false)}
          />
        )}
      </Suspense>

      {/* Toast with optional Action + Undo */}
      {toast && (
        <div className="fixed bottom-20 md:bottom-6 right-4 left-4 md:left-auto z-50 flex items-center justify-between gap-2.5 px-4 py-3 rounded-xl bg-[var(--ink)] text-[var(--bg)] text-xs sm:text-sm font-semibold shadow-[var(--shadow-float)]">
          <span>{toast.msg}</span>
          <div className="flex items-center gap-1.5 shrink-0">
            {toast.action && (
              <button
                type="button"
                onClick={() => {
                  toast.action?.onClick();
                  setToast(null);
                }}
                className="px-2.5 py-1 rounded-lg bg-[var(--accent)] text-[var(--accent-ink)] text-xs font-bold cursor-pointer"
              >
                {toast.action.label}
              </button>
            )}
            {toast.undo && (
              <button
                type="button"
                onClick={() => {
                  toast.undo?.();
                  setToast(null);
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-bold cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Desfazer</span>
              </button>
            )}
          </div>
        </div>
      )}
    </>
  );
}

export default App;
