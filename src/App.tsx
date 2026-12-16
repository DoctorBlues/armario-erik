import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { RotateCcw } from "lucide-react";
import { AppShell } from "./components/AppShell";
import { CardPreviewModal } from "./components/CardPreviewModal";
import { LoginScreen } from "./components/LoginScreen";
import { NewPieceModal, type NewPiecePrefill } from "./components/NewPieceModal";
import { PieceStudioModal } from "./components/PieceStudioModal";
import { RapidReviewModal } from "./components/RapidReviewModal";
import { renderEditorialLookCard } from "./lib/cardExport";
import { countValidCombinations, PERFIL } from "./lib/engine";
import { fetchSignedPhotoMap, fetchSingleSignedUrl, PHOTO_BUCKET, supabase } from "./lib/supabase";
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
import { BuilderView } from "./views/BuilderView";
import { LaundryView } from "./views/LaundryView";
import { ShoppingView } from "./views/ShoppingView";
import { TodayView } from "./views/TodayView";
import { WardrobeView } from "./views/WardrobeView";
import { WeekPackView } from "./views/WeekPackView";

const EMPTY_STATE: UserState = {
  theme: "light",
  favorites: [],
  week_config: DEFAULT_WEEK,
  triage_done: {},
  bought: {},
  pack_checked: {},
};

export function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [authReady, setAuthReady] = useState(false);

  const [pieces, setPieces] = useState<Piece[]>([]);
  const [looks, setLooks] = useState<Look[]>([]);
  const [history, setHistory] = useState<WearEntry[]>([]);
  const [userState, setUserState] = useState<UserState>(EMPTY_STATE);
  const [photoUrls, setPhotoUrls] = useState<Record<string, string>>({});
  const [dataLoading, setDataLoading] = useState(false);
  const signedAtRef = useRef(0);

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

  // Toast with optional Undo action
  const [toast, setToast] = useState<{ msg: string; undo?: () => void } | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const notify = useCallback((msg: string, undo?: () => void) => {
    setToast({ msg, undo });
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), undo ? 5000 : 2800);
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

  // Load wardrobe data from Supabase when signed in
  const loadWardrobeData = useCallback(async (uid: string) => {
    setDataLoading(true);
    try {
      const [pRes, lRes, hRes, sRes] = await Promise.all([
        supabase.from("pieces").select("*").eq("user_id", uid).order("id"),
        supabase.from("looks").select("*").eq("user_id", uid).order("id"),
        supabase.from("wear_history").select("*").eq("user_id", uid).order("worn_at", { ascending: false }).limit(60),
        supabase.from("user_state").select("*").eq("user_id", uid).maybeSingle(),
      ]);

      if (pRes.data) {
        const list = pRes.data as Piece[];
        setPieces(list);
        const signed = await fetchSignedPhotoMap(list);
        setPhotoUrls(signed.urls);
        signedAtRef.current = signed.signedAt;
      }
      if (lRes.data) setLooks(lRes.data as Look[]);
      if (hRes.data) setHistory(hRes.data as WearEntry[]);
      if (sRes.data) {
        const st = sRes.data as Partial<UserState>;
        setUserState({
          user_id: uid,
          theme: st.theme === "dark" ? "dark" : "light",
          favorites: Array.isArray(st.favorites) ? st.favorites : [],
          week_config: Array.isArray(st.week_config) && st.week_config.length === 7 ? st.week_config : DEFAULT_WEEK,
          triage_done: st.triage_done || {},
          bought: st.bought || {},
          pack_checked: st.pack_checked || {},
        });
      }
    } finally {
      setDataLoading(false);
    }
  }, []);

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

  // Auto-refresh signed URLs if tab returns after 45 min
  useEffect(() => {
    function onVis() {
      if (document.visibilityState === "visible" && pieces.length > 0 && Date.now() - signedAtRef.current > 45 * 60 * 1000) {
        fetchSignedPhotoMap(pieces).then((s) => {
          setPhotoUrls(s.urls);
          signedAtRef.current = s.signedAt;
        });
      }
    }
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, [pieces]);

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
      const isRain = (cur.precipitation || 0) > 0.2 || [51, 53, 55, 61, 63, 65, 80, 81, 82, 95].includes(cur.weather_code);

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
        setLiveSummary(`Sensação ${feels}°C · Vento ${wind} km/h · Hoje ${daily[0]?.min}°/${daily[0]?.max}° (${daily[0]?.rainP}% chuva)`);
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
      await supabase.from("user_state").upsert({
        user_id: session.user.id,
        theme: next.theme,
        favorites: next.favorites,
        week_config: next.week_config,
        triage_done: next.triage_done,
        bought: next.bought,
        pack_checked: next.pack_checked,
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
      const path = `${uid}/${id}.jpg`;
      const cur = pieces.find((p) => p.id === id);
      const nextVer = (cur?.photo_version || 1) + 1;

      const { error: upErr } = await supabase.storage
        .from(PHOTO_BUCKET)
        .upload(path, blob, { contentType: "image/jpeg", upsert: true });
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

      const freshUrl = await fetchSingleSignedUrl(path, nextVer);
      if (freshUrl) {
        setPhotoUrls((prev) => ({ ...prev, [id]: freshUrl }));
      }
    },
    [session?.user?.id, pieces, savePiecePatch, notify]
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
      if (payload.photoBlob) {
        photoPath = `${uid}/${newId}.jpg`;
        const { error: upErr } = await supabase.storage
          .from(PHOTO_BUCKET)
          .upload(photoPath, payload.photoBlob, { contentType: "image/jpeg", upsert: true });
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
        fit_mode: /^[SA]/.test(newId) ? "contain" : "auto",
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
      if (photoPath) {
        const url = await fetchSingleSignedUrl(photoPath, 1);
        if (url) setPhotoUrls((prev) => ({ ...prev, [newId]: url }));
      }
      notify(`Peça ${newId} adicionada ao armário!`);
    },
    [session?.user?.id, pieces, notify]
  );

  // Mark worn with 5-sec Undo
  const handleMarkWorn = useCallback(
    async (rec: OutfitRec, ctxLabel: string) => {
      if (!session?.user?.id) return;
      const uid = session.user.id;
      const ids = [rec.t.id, rec.layer?.id, rec.b.id, rec.s.id].filter(Boolean) as string[];
      const prevLaundry = rec.t.in_laundry;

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
          if (p.id === rec.t.id) return { ...p, in_laundry: true, wear_count: p.wear_count + 1 };
          if (ids.includes(p.id)) return { ...p, wear_count: p.wear_count + 1 };
          return p;
        })
      );

      await Promise.all(
        ids.map((id) => {
          const cur = pieces.find((x) => x.id === id);
          const nextWear = (cur?.wear_count || 0) + 1;
          return supabase
            .from("pieces")
            .update({
              wear_count: nextWear,
              ...(id === rec.t.id ? { in_laundry: true } : {}),
            })
            .eq("user_id", uid)
            .eq("id", id);
        })
      );

      notify(`Registrado! ${rec.t.id} foi para o cesto.`, async () => {
        if (inserted) {
          await supabase.from("wear_history").delete().eq("id", inserted.id);
          setHistory((prev) => prev.filter((h) => h.id !== inserted.id));
        }
        setPieces((prev) =>
          prev.map((p) => {
            if (p.id === rec.t.id) return { ...p, in_laundry: prevLaundry, wear_count: Math.max(0, p.wear_count - 1) };
            if (ids.includes(p.id)) return { ...p, wear_count: Math.max(0, p.wear_count - 1) };
            return p;
          })
        );
        await supabase
          .from("pieces")
          .update({ in_laundry: prevLaundry, wear_count: rec.t.wear_count })
          .eq("user_id", uid)
          .eq("id", rec.t.id);
      });
    },
    [session?.user?.id, pieces, notify]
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
          <>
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
                onChangeWeather={setWeather}
                onToggleRain={() => setRain((r) => !r)}
                onRefreshWeather={fetchWeather}
                onMarkWorn={handleMarkWorn}
                onEditInBuilder={(rec) => {
                  setBuilderSelection({
                    T: rec.t.id,
                    L: rec.layer?.id || null,
                    B: rec.b.id,
                    S: rec.s.id,
                  });
                  setActiveTab("montar");
                }}
                onOpenCard={async (rec, subtitle, kicker) => {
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
                }}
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
                onSaveFavorite={(fav) =>
                  patchUserState({ favorites: [fav, ...userState.favorites].slice(0, 40) })
                }
                onDeleteFavorite={(idx) =>
                  patchUserState({
                    favorites: userState.favorites.filter((_, i) => i !== idx),
                  })
                }
                onOpenCard={async (rec, subtitle, kicker) => {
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
                    tipText: rec.tip || "",
                  });
                  setCardPreview(rendered);
                }}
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
                  setActiveTab("montar");
                }}
                onOpenCard={async (rec, subtitle, kicker) => {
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
                    tipText: rec.tip || "",
                  });
                  setCardPreview(rendered);
                }}
                onInspectPiece={setInspectId}
                onNotify={(m) => notify(m)}
              />
            )}

            {activeTab === "cesto" && (
              <LaundryView
                pieces={pieces}
                photoUrls={photoUrls}
                history={history}
                onToggleLaundry={(id, inLaundry) => {
                  savePiecePatch(id, { in_laundry: inLaundry });
                  notify(inLaundry ? `${id} foi para o cesto.` : `${id} voltou limpo!`);
                }}
                onWashAll={async () => {
                  setPieces((prev) => prev.map((p) => ({ ...p, in_laundry: false })));
                  await supabase
                    .from("pieces")
                    .update({ in_laundry: false })
                    .eq("user_id", session.user.id)
                    .eq("in_laundry", true);
                  notify("Cesto esvaziado! Todas as peças disponíveis.");
                }}
                onDeleteHistoryEntry={async (id) => {
                  setHistory((prev) => prev.filter((h) => h.id !== id));
                  await supabase.from("wear_history").delete().eq("id", id);
                }}
                onClearHistory={async () => {
                  setHistory([]);
                  setPieces((prev) => prev.map((p) => ({ ...p, wear_count: 0 })));
                  await supabase.from("wear_history").delete().eq("user_id", session.user.id);
                  await supabase.from("pieces").update({ wear_count: 0 }).eq("user_id", session.user.id);
                  notify("Histórico limpo.");
                }}
                onLoadInBuilder={(fav) => {
                  setBuilderSelection(fav);
                  setActiveTab("montar");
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
                onLoadInBuilder={(fav) => {
                  setBuilderSelection(fav);
                  setActiveTab("montar");
                }}
                onOpenCard={async (rec, subtitle, kicker) => {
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
                    tipText: rec.tip || "",
                  });
                  setCardPreview(rendered);
                }}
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
          </>
        )}
      </AppShell>

      {/* Modals */}
      <PieceStudioModal
        piece={inspectedPiece}
        pieces={pieces}
        photoUrls={photoUrls}
        onClose={() => setInspectId(null)}
        onSelectPiece={setInspectId}
        onSavePiece={savePiecePatch}
        onUploadPhoto={uploadPiecePhoto}
        onUseInBuilder={(id, asLayer) => {
          const p = pieces.find((x) => x.id === id);
          if (!p) return;
          if (/^[PB]/.test(id)) setBuilderSelection({ T: "C17", L: null, B: id, S: "S07" });
          else if (/^S/.test(id)) setBuilderSelection({ T: "C17", L: null, B: "P04", S: id });
          else if (asLayer) setBuilderSelection({ T: "C51", L: id, B: "P11", S: "S07" });
          else setBuilderSelection({ T: id, L: null, B: "P04", S: "S07" });
          setActiveTab("montar");
        }}
        onNotify={(m) => notify(m)}
      />

      <NewPieceModal
        open={newPieceOpen}
        prefill={newPiecePrefill}
        onClose={() => setNewPieceOpen(false)}
        onCreate={createNewPiece}
      />

      <RapidReviewModal
        open={rapidOpen}
        pieces={pieces}
        photoUrls={photoUrls}
        onClose={() => setRapidOpen(false)}
        onUpdatePiece={savePiecePatch}
        onOpenStudio={(id) => setInspectId(id)}
      />

      <CardPreviewModal
        card={cardPreview}
        onClose={() => setCardPreview(null)}
        onNotify={(m) => notify(m)}
      />

      {/* Toast with optional Undo */}
      {toast && (
        <div className="fixed bottom-20 md:bottom-6 right-4 left-4 md:left-auto z-50 flex items-center justify-between gap-3 px-4 py-3 rounded-xl bg-[var(--ink)] text-[var(--bg)] text-xs sm:text-sm font-semibold shadow-[var(--shadow-float)]">
          <span>{toast.msg}</span>
          {toast.undo && (
            <button
              type="button"
              onClick={() => {
                toast.undo?.();
                setToast(null);
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-bold cursor-pointer shrink-0"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Desfazer</span>
            </button>
          )}
        </div>
      )}
    </>
  );
}

export default App;
