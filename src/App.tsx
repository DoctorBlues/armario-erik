import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { RotateCcw } from "lucide-react";
import { AppShell } from "./components/AppShell";
import { LoginScreen } from "./components/LoginScreen";
import type { NewPiecePrefill } from "./components/NewPieceModal";
import type { SaveLookDraft } from "./components/SaveLookModal";
import { renderEditorialLookCard } from "./lib/cardExport";
import { countValidCombinations, maxWearsBeforeWash, PERFIL } from "./lib/engine";
import {
  clearOfflinePhotoCache,
  downloadAndCachePhotos,
  getPhotoCacheStats,
  hydrateCachedPhotos,
  loadOfflineSnapshot,
  photoCacheKey,
  putCachedPhoto,
  saveOfflineSnapshot,
} from "./lib/photoCache";
import { fetchSignedPhotoMap, PHOTO_BUCKET, supabase } from "./lib/supabase";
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
  const [offlineCacheStatus, setOfflineCacheStatus] = useState({
    cached: 0,
    total: 0,
    bytes: 0,
    syncing: false,
  });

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
  const [builderSelection, setBuilderSelection] = useState<SavedFavoriteLook | null>(null);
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
        undo || action ? 6500 : 2800
      );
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

  // Online / Offline listener
  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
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
      // Show remote signed URLs immediately for any pieces not yet in IndexedDB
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
    saveOfflineSnapshot({
      uid: session.user.id,
      pieces,
      looks,
      history,
      userState,
      savedAt: Date.now(),
    });
  }, [session?.user?.id, pieces, looks, history, userState]);

  // Load wardrobe data: instant IndexedDB hydrate -> Supabase cloud refresh
  const loadWardrobeData = useCallback(
    async (uid: string) => {
      setDataLoading(true);
      try {
        // 1. Instant offline boot from IndexedDB
        const snap = await loadOfflineSnapshot(uid);
        if (snap && snap.pieces.length > 0) {
          setPieces(snap.pieces);
          setLooks(snap.looks || []);
          setHistory(snap.history || []);
          setUserState({
            ...EMPTY_STATE,
            ...snap.userState,
            wear_since_wash: snap.userState?.wear_since_wash || {},
          });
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

        // 2. Fresh cloud sync from Supabase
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

        if (pRes.data) {
          const list = pRes.data as Piece[];
          setPieces(list);
          void syncPhotosWithCache(list);
        }
        if (lRes.data) setLooks(lRes.data as Look[]);
        if (hRes.data) setHistory(hRes.data as WearEntry[]);
        if (sRes.data) {
          const st = sRes.data as Partial<UserState>;
          setUserState({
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
          });
        }
      } finally {
        setDataLoading(false);
      }
    },
    [mergePhotoUrls, syncPhotosWithCache]
  );

  useEffect(() => {
    if (session?.user?.id) {
      loadWardrobeData(session.user.id);
    } else {
      setPieces([]);
      setLooks([]);
      setHistory([]);
      setPhotoUrls({});
    }
  }, [session?.user?.id, loadWardrobeData]);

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

  // Persist user_state helper
  const patchUserState = useCallback(
    async (patch: Partial<UserState>) => {
      if (!session?.user?.id) return;
      const next = { ...userState, ...patch, user_id: session.user.id };
      setUserState(next);
      if (!navigator.onLine) return;
      await supabase.from("user_state").upsert({
        user_id: session.user.id,
        theme: next.theme,
        favorites: next.favorites,
        week_config: next.week_config,
        triage_done: next.triage_done,
        bought: next.bought,
        pack_checked: next.pack_checked,
        wear_since_wash: next.wear_since_wash,
        updated_at: new Date().toISOString(),
      });
    },
    [session?.user?.id, userState]
  );

  // Piece mutation helpers
  const savePiecePatch = useCallback(
    async (id: string, patch: Partial<Piece>) => {
      if (!session?.user?.id) return;
      setPieces((prev) => prev.map((p) => (p.id === id ? { ...p, ...patch } : p)));
      if (!navigator.onLine) {
        notify("Salvo localmente (sem internet no momento).");
        return;
      }
      const { error } = await supabase
        .from("pieces")
        .update({ ...patch, updated_at: new Date().toISOString() })
        .eq("user_id", session.user.id)
        .eq("id", id);
      if (error) notify("Erro ao salvar alteração: " + error.message);
    },
    [session?.user?.id, notify]
  );

  const uploadPiecePhoto = useCallback(
    async (id: string, blob: Blob, fitMode?: FitMode) => {
      if (!session?.user?.id) return;
      const uid = session.user.id;
      const ext = blob.type === "image/webp" ? "webp" : blob.type === "image/png" ? "png" : "jpg";
      const contentType =
        ext === "webp" ? "image/webp" : ext === "png" ? "image/png" : "image/jpeg";
      const path = `${uid}/${id}.${ext}`;
      const cur = pieces.find((p) => p.id === id);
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
      await savePiecePatch(id, patch);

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
    [session?.user?.id, pieces, savePiecePatch, mergePhotoUrls, notify]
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
      const existingNums = pieces
        .filter((p) => p.id.startsWith(payload.prefix))
        .map((p) => parseInt(p.id.slice(1), 10))
        .filter((n) => !Number.isNaN(n));
      const nextNum = (existingNums.length ? Math.max(...existingNums) : 0) + 1;
      const newId = `${payload.prefix}${String(nextNum).padStart(2, "0")}`;

      let photoPath: string | null = null;
      let isCutout = false;
      if (payload.photoBlob) {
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

      const { error } = await supabase.from("pieces").insert(newPiece);
      if (error) {
        notify("Erro ao criar peça: " + error.message);
        return;
      }

      setPieces((prev) => [...prev, newPiece]);
      if (photoPath && payload.photoBlob) {
        const key = photoCacheKey({ photo_path: photoPath, photo_version: 1 });
        if (key) {
          const url = await putCachedPhoto(newId, key, payload.photoBlob);
          mergePhotoUrls({ [newId]: url });
        }
      }
      notify(`Peça ${newId} adicionada ao armário!`);
    },
    [session?.user?.id, pieces, mergePhotoUrls, notify]
  );

  // Lookbook CRUD
  const handleSaveLook = useCallback(
    async (look: Omit<Look, "user_id">) => {
      if (!session?.user?.id) return;
      const uid = session.user.id;
      if (typeof look.id === "number") {
        const { error } = await supabase
          .from("looks")
          .update({
            titulo: look.titulo || "",
            contexto: look.contexto,
            cima: look.cima,
            baixo: look.baixo,
            camada: look.camada,
            calcado: look.calcado,
            motivo: look.motivo,
          })
          .eq("user_id", uid)
          .eq("id", look.id);
        if (error) {
          notify("Erro ao atualizar look: " + error.message);
          return;
        }
        setLooks((prev) => prev.map((l) => (l.id === look.id ? { ...l, ...look } : l)));
        notify("Look atualizado no Lookbook!");
      } else {
        const { data, error } = await supabase
          .from("looks")
          .insert({
            user_id: uid,
            titulo: look.titulo || "",
            contexto: look.contexto,
            cima: look.cima,
            baixo: look.baixo,
            camada: look.camada,
            calcado: look.calcado,
            motivo: look.motivo,
          })
          .select()
          .single();
        if (error) {
          notify("Erro ao salvar look: " + error.message);
          return;
        }
        if (data) setLooks((prev) => [data as Look, ...prev]);
        notify("Look salvo no Lookbook!");
      }
    },
    [session?.user?.id, notify]
  );

  const handleDeleteLook = useCallback(
    async (id: number) => {
      if (!session?.user?.id) return;
      const { error } = await supabase
        .from("looks")
        .delete()
        .eq("user_id", session.user.id)
        .eq("id", id);
      if (error) {
        notify("Erro ao remover look: " + error.message);
        return;
      }
      setLooks((prev) => prev.filter((l) => l.id !== id));
      notify("Look removido do Lookbook.");
    },
    [session?.user?.id, notify]
  );

  // Toggle laundry with automatic wear_since_wash reset when cleaned
  const handleToggleLaundry = useCallback(
    (id: string, inLaundry: boolean) => {
      void savePiecePatch(id, { in_laundry: inLaundry });
      if (!inLaundry && userState.wear_since_wash[id]) {
        const nextMap = { ...userState.wear_since_wash };
        delete nextMap[id];
        void patchUserState({ wear_since_wash: nextMap });
      }
      notify(inLaundry ? `${id} foi para o cesto.` : `${id} voltou limpo!`);
    },
    [savePiecePatch, userState.wear_since_wash, patchUserState, notify]
  );

  // Mark worn with smart wear-before-wash counter + 6.5s Undo
  const handleMarkWorn = useCallback(
    async (rec: OutfitRec, ctxLabel: string) => {
      if (!session?.user?.id) return;
      const uid = session.user.id;
      const ids = [rec.t.id, rec.layer?.id, rec.b.id, rec.s.id].filter(Boolean) as string[];
      const prevLaundry = rec.t.in_laundry;
      const prevWearMap = { ...userState.wear_since_wash };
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

      const { data: inserted } = await supabase
        .from("wear_history")
        .insert({
          user_id: uid,
          ctx: ctxLabel,
          top_id: rec.t.id,
          layer_id: rec.layer?.id || null,
          bottom_id: rec.b.id,
          shoe_id: rec.s.id,
        })
        .select()
        .single();

      if (inserted) {
        setHistory((prev) => [inserted as WearEntry, ...prev]);
      }

      setPieces((prev) =>
        prev.map((p) => {
          if (p.id === rec.t.id) {
            return {
              ...p,
              in_laundry: topToLaundry ? true : p.in_laundry,
              wear_count: p.wear_count + 1,
            };
          }
          if (ids.includes(p.id)) return { ...p, wear_count: p.wear_count + 1 };
          return p;
        })
      );

      await Promise.all([
        patchUserState({ wear_since_wash: nextWearMap }),
        ...ids.map((id) => {
          const cur = pieces.find((x) => x.id === id);
          const nextWear = (cur?.wear_count || 0) + 1;
          return supabase
            .from("pieces")
            .update({
              wear_count: nextWear,
              ...(id === rec.t.id && topToLaundry ? { in_laundry: true } : {}),
            })
            .eq("user_id", uid)
            .eq("id", id);
        }),
      ]);

      const firstDue = dueForWash[0];
      const msg = firstDue
        ? `Registrado! ${rec.t.id} no cesto · ${firstDue.piece.id} atingiu ${firstDue.cur}/${firstDue.max} usos.`
        : topToLaundry
          ? `Registrado! ${rec.t.id} foi para o cesto.`
          : `Registrado! Usos atualizados.`;

      const washAction = firstDue
        ? {
            label: `Lavar ${firstDue.piece.id}`,
            onClick: () => {
              void savePiecePatch(firstDue.piece.id, { in_laundry: true });
              notify(`${firstDue.piece.id} enviada para o cesto!`);
            },
          }
        : undefined;

      notify(
        msg,
        async () => {
          if (inserted) {
            await supabase.from("wear_history").delete().eq("id", inserted.id);
            setHistory((prev) => prev.filter((h) => h.id !== inserted.id));
          }
          setPieces((prev) =>
            prev.map((p) => {
              if (p.id === rec.t.id) {
                return {
                  ...p,
                  in_laundry: prevLaundry,
                  wear_count: Math.max(0, p.wear_count - 1),
                };
              }
              if (ids.includes(p.id)) return { ...p, wear_count: Math.max(0, p.wear_count - 1) };
              return p;
            })
          );
          await Promise.all([
            patchUserState({ wear_since_wash: prevWearMap }),
            supabase
              .from("pieces")
              .update({ in_laundry: prevLaundry, wear_count: rec.t.wear_count })
              .eq("user_id", uid)
              .eq("id", rec.t.id),
          ]);
        },
        washAction
      );
    },
    [session?.user?.id, pieces, userState.wear_since_wash, patchUserState, savePiecePatch, notify]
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
        onToggleTheme={() =>
          patchUserState({ theme: userState.theme === "dark" ? "light" : "dark" })
        }
        onOpenNewPiece={() => {
          setNewPiecePrefill(null);
          setNewPieceOpen(true);
        }}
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
                  setBuilderSelection({
                    T: rec.t.id,
                    L: rec.layer?.id || null,
                    B: rec.b.id,
                    S: rec.s.id,
                  });
                  switchTab("montar");
                }}
                onOpenCard={openLookCard}
                onInspectPiece={setInspectId}
                onNotify={(m) => notify(m)}
              />
            )}

            {activeTab === "montar" && (
              <BuilderView
                pieces={pieces}
                photoUrls={photoUrls}
                favorites={userState.favorites}
                initialSelection={builderSelection}
                onMarkWorn={handleMarkWorn}
                onSaveToLookbook={(draft) => setSaveLookDraft(draft)}
                onDeleteFavorite={(idx) =>
                  patchUserState({
                    favorites: userState.favorites.filter((_, i) => i !== idx),
                  })
                }
                onOpenCard={openLookCard}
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
                onUpdateWeekConfig={(next: WeekDayConfig[]) =>
                  patchUserState({ week_config: next })
                }
                onUpdatePackChecked={(next) => patchUserState({ pack_checked: next })}
                onMarkWorn={handleMarkWorn}
                onEditInBuilder={(rec) => {
                  setBuilderSelection({
                    T: rec.t.id,
                    L: rec.layer?.id || null,
                    B: rec.b.id,
                    S: rec.s.id,
                  });
                  switchTab("montar");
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
                onResetWearSinceWash={(id) => {
                  const nextMap = { ...userState.wear_since_wash };
                  delete nextMap[id];
                  void patchUserState({ wear_since_wash: nextMap });
                  notify(`Contador de usos de ${id} zerado.`);
                }}
                onWashAll={async () => {
                  const dirtyIds = new Set(pieces.filter((p) => p.in_laundry).map((p) => p.id));
                  setPieces((prev) => prev.map((p) => ({ ...p, in_laundry: false })));
                  const nextWear = { ...userState.wear_since_wash };
                  dirtyIds.forEach((id) => delete nextWear[id]);
                  await Promise.all([
                    patchUserState({ wear_since_wash: nextWear }),
                    supabase
                      .from("pieces")
                      .update({ in_laundry: false })
                      .eq("user_id", session.user.id)
                      .eq("in_laundry", true),
                  ]);
                  notify("Cesto esvaziado! Todas as peças disponíveis.");
                }}
                onDeleteHistoryEntry={async (id) => {
                  setHistory((prev) => prev.filter((h) => h.id !== id));
                  await supabase.from("wear_history").delete().eq("id", id);
                }}
                onClearHistory={async () => {
                  setHistory([]);
                  setPieces((prev) => prev.map((p) => ({ ...p, wear_count: 0 })));
                  await Promise.all([
                    patchUserState({ wear_since_wash: {} }),
                    supabase.from("wear_history").delete().eq("user_id", session.user.id),
                    supabase.from("pieces").update({ wear_count: 0 }).eq("user_id", session.user.id),
                  ]);
                  notify("Histórico limpo.");
                }}
                onLoadInBuilder={(fav) => {
                  setBuilderSelection(fav);
                  switchTab("montar");
                }}
                onInspectPiece={setInspectId}
              />
            )}

            {activeTab === "acervo" && (
              <WardrobeView
                pieces={pieces}
                looks={looks}
                photoUrls={photoUrls}
                onInspectPiece={setInspectId}
                onBatchUpdateDecision={async (ids, decisao: Decision) => {
                  setPieces((prev) =>
                    prev.map((p) => (ids.includes(p.id) ? { ...p, decisao } : p))
                  );
                  await supabase
                    .from("pieces")
                    .update({ decisao })
                    .eq("user_id", session.user.id)
                    .in("id", ids);
                  notify(`${ids.length} peças marcadas como ${decisao}.`);
                }}
                onOpenNewPiece={() => {
                  setNewPiecePrefill(null);
                  setNewPieceOpen(true);
                }}
                onOpenRapidReview={() => setRapidOpen(true)}
                onOpenSaveLook={(draft) => setSaveLookDraft(draft)}
                onDeleteLook={handleDeleteLook}
                onMarkWorn={handleMarkWorn}
                onLoadInBuilder={(fav) => {
                  setBuilderSelection(fav);
                  switchTab("montar");
                }}
                onOpenCard={openLookCard}
              />
            )}

            {activeTab === "compras" && (
              <ShoppingView
                pieces={pieces}
                photoUrls={photoUrls}
                bought={userState.bought}
                triageDone={userState.triage_done}
                onToggleBought={(id) =>
                  patchUserState({
                    bought: { ...userState.bought, [id]: !userState.bought[id] },
                  })
                }
                onToggleTriageDone={(id) =>
                  patchUserState({
                    triage_done: {
                      ...userState.triage_done,
                      [id]: !userState.triage_done[id],
                    },
                  })
                }
                onUpdatePiece={savePiecePatch}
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
            onSavePiece={savePiecePatch}
            onUploadPhoto={uploadPiecePhoto}
            onUseAsAnchorToday={(id) => {
              setTodayAnchorId(id);
              switchTab("hoje");
              notify(`Montando looks de hoje em volta de ${id}!`);
            }}
            onUseInBuilder={(id, asLayer) => {
              const p = pieces.find((x) => x.id === id);
              if (!p) return;
              if (/^[PB]/.test(id)) setBuilderSelection({ T: "C17", L: null, B: id, S: "S07" });
              else if (/^S/.test(id)) setBuilderSelection({ T: "C17", L: null, B: "P04", S: id });
              else if (asLayer) setBuilderSelection({ T: "C51", L: id, B: "P11", S: "S07" });
              else setBuilderSelection({ T: id, L: null, B: "P04", S: "S07" });
              switchTab("montar");
            }}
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
            onUpdatePiece={savePiecePatch}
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
