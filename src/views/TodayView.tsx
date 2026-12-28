import { useEffect, useState } from "react";
import {
  Activity,
  BookmarkPlus,
  Check,
  ChevronDown,
  ChevronUp,
  CloudRain,
  Coffee,
  Image as ImageIcon,
  Layers,
  Moon,
  Pin,
  RefreshCw,
  SlidersHorizontal,
  Stethoscope,
  Thermometer,
  Trophy,
  Tv,
  Video,
  X,
} from "lucide-react";
import { LookFlatLay, type FlatLaySlotKey } from "../components/LookFlatLay";
import type { SaveLookDraft } from "../components/SaveLookModal";
import {
  CONTEXT_LABELS,
  type ContextKey,
  type ForecastDay,
  type OutfitRec,
  type Piece,
  type WeatherBand,
} from "../lib/types";
import { quickSwapPiece, recommendWithAnchor } from "../lib/engine";

interface TodayViewProps {
  pieces: Piece[];
  photoUrls: Record<string, string>;
  recentIds: string[];
  weather: WeatherBand;
  rain: boolean;
  liveTemp: string;
  liveSummary: string;
  todayForecast: ForecastDay | null;
  anchorId: string | null;
  onChangeAnchor: (id: string | null) => void;
  onOpenAnchorPicker: () => void;
  onChangeWeather: (w: WeatherBand) => void;
  onToggleRain: () => void;
  onRefreshWeather: () => void;
  onMarkWorn: (rec: OutfitRec, ctxLabel: string) => void;
  onSaveToLookbook: (draft: SaveLookDraft) => void;
  onEditInBuilder: (rec: OutfitRec) => void;
  onOpenCard: (rec: OutfitRec, subtitle: string, kicker: string) => void;
  onCastToTv: (rec: OutfitRec, ctxLabel: string) => void;
  onInspectPiece: (id: string) => void;
  onNotify: (msg: string) => void;
}

const CTX_ITEMS: { key: ContextKey; label: string; short: string; icon: typeof Stethoscope }[] = [
  { key: "consultorio", label: "Consultório", short: "Consultório", icon: Stethoscope },
  { key: "uti", label: "Plantão / Hospital", short: "Plantão", icon: Activity },
  { key: "video", label: "Vídeo", short: "Vídeo", icon: Video },
  { key: "dia", label: "Dia a dia", short: "Dia a dia", icon: Coffee },
  { key: "noite", label: "Noite", short: "Noite", icon: Moon },
  { key: "fimdesemana", label: "Fim de semana", short: "Fds", icon: Trophy },
];

export function TodayView({
  pieces,
  photoUrls,
  recentIds,
  weather,
  rain,
  liveTemp,
  liveSummary,
  todayForecast,
  anchorId,
  onChangeAnchor,
  onOpenAnchorPicker,
  onChangeWeather,
  onToggleRain,
  onRefreshWeather,
  onMarkWorn,
  onSaveToLookbook,
  onEditInBuilder,
  onOpenCard,
  onCastToTv,
  onInspectPiece,
  onNotify,
}: TodayViewProps) {
  const [ctx, setCtx] = useState<ContextKey>("consultorio");
  const [jaleco, setJaleco] = useState(true);
  const [cleanOnly, setCleanOnly] = useState(true);
  const [hideReview, setHideReview] = useState(true);
  const [seed, setSeed] = useState(0);
  const [popover, setPopover] = useState<"weather" | "filters" | null>(null);
  const [recs, setRecs] = useState<OutfitRec[]>([]);
  const [relaxedNotice, setRelaxedNotice] = useState<string | null>(null);
  const [expandedCards, setExpandedCards] = useState<Record<number, boolean>>({});

  const anchorPiece = anchorId ? pieces.find((p) => p.id === anchorId) || null : null;

  useEffect(() => {
    const res = recommendWithAnchor(
      pieces,
      { ctx, weather, rain, jaleco, cleanOnly, hideReview, recentIds, seedOffset: seed, anchorId },
      3
    );
    setRecs(res.recs);
    setRelaxedNotice(res.relaxedNotice);
    setExpandedCards({});
  }, [pieces, ctx, weather, rain, jaleco, cleanOnly, hideReview, recentIds, seed, anchorId]);

  function handleQuickSwap(recIdx: number, slot: FlatLaySlotKey) {
    const cur = recs[recIdx];
    if (!cur) return;
    const engineSlot = slot === "T" ? "t" : slot === "L" ? "layer" : slot === "B" ? "b" : "s";
    const next = quickSwapPiece(pieces, cur, engineSlot, {
      ctx,
      weather,
      rain,
      jaleco,
      cleanOnly,
      hideReview,
    });
    if (!next) {
      onNotify("Sem outra alternativa limpa para esta peça neste contexto.");
      return;
    }
    setRecs((prev) => prev.map((r, i) => (i === recIdx ? next : r)));
    onNotify(`Trocado para ${next.swappedTo.id} (${next.swappedTo.color || next.swappedTo.cat})`);
  }

  const weatherLabel =
    weather === "calor" ? "Calor" : weather === "frio" ? "Frio" : "Ameno";
  const showAmplitude =
    todayForecast &&
    todayForecast.max - todayForecast.min >= 8 &&
    weather === "calor";
  const hasCustomFilter = !cleanOnly || !hideReview;

  return (
    <div className="space-y-3.5">
      {/* Ultra-Clean Mobile-First Control Bar (keeps full flat-lay above the fold!) */}
      <div className="space-y-2 relative">
        {/* Row 1: Horizontal Context Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5 -mx-3.5 px-3.5 sm:mx-0 sm:px-0">
          {CTX_ITEMS.map(({ key, label, short, icon: Icon }) => {
            const active = ctx === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => {
                  setCtx(key);
                  setSeed(0);
                }}
                className={`flex-none h-9 px-3 rounded-full text-xs sm:text-[13px] font-semibold inline-flex items-center gap-1.5 border transition cursor-pointer ${
                  active
                    ? "bg-[var(--accent)] text-[var(--accent-ink)] border-[var(--accent)] shadow-xs"
                    : "bg-[var(--surface-1)] border-[var(--line)] text-[var(--ink-2)] hover:text-[var(--ink)]"
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span className="sm:hidden">{short}</span>
                <span className="hidden sm:inline">{label}</span>
              </button>
            );
          })}
        </div>

        {/* Row 2: Compact Single-Line Utility Strip */}
        <div className="flex items-center justify-between gap-1.5">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar min-w-0 py-0.5">
            <button
              type="button"
              onClick={() => setPopover((p) => (p === "weather" ? null : "weather"))}
              className="flex-none h-8 px-2.5 rounded-full bg-[var(--surface-1)] border border-[var(--line)] hover:bg-[var(--surface-2)] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer tabular-nums"
            >
              <Thermometer className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
              <span>
                {liveTemp.replace("°C", "°")} · {weatherLabel}
              </span>
              {rain && <CloudRain className="w-3 h-3 text-[var(--accent)]" />}
              <ChevronDown className="w-3 h-3 opacity-50" />
            </button>

            <button
              type="button"
              onClick={onOpenAnchorPicker}
              className={`flex-none h-8 px-2.5 rounded-full text-xs font-semibold inline-flex items-center gap-1 cursor-pointer border transition ${
                anchorPiece
                  ? "bg-[var(--accent)] text-[var(--accent-ink)] border-[var(--accent)]"
                  : "bg-[var(--surface-1)] border-[var(--line)] hover:bg-[var(--surface-2)] text-[var(--ink)]"
              }`}
            >
              <Pin className="w-3 h-3 shrink-0" />
              <span>{anchorPiece ? anchorPiece.id : "Por peça"}</span>
            </button>

            {anchorPiece && (
              <button
                type="button"
                onClick={() => onChangeAnchor(null)}
                aria-label="Soltar peça fixa"
                className="flex-none w-8 h-8 rounded-full bg-[var(--bad-soft)] text-[var(--bad)] flex items-center justify-center cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}

            {ctx === "video" && (
              <button
                type="button"
                onClick={() => setJaleco((j) => !j)}
                className={`flex-none h-8 px-2.5 rounded-full text-xs font-semibold inline-flex items-center gap-1 cursor-pointer border ${
                  jaleco
                    ? "bg-[var(--accent-soft)] border-[var(--accent)]/30 text-[var(--accent)]"
                    : "bg-[var(--surface-1)] border-[var(--line)] text-[var(--ink-2)]"
                }`}
              >
                <span>{jaleco ? "c/ Jaleco" : "s/ Jaleco"}</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setPopover((p) => (p === "filters" ? null : "filters"))}
              aria-label="Filtros de sugestão"
              className={`w-8 h-8 sm:w-auto sm:px-2.5 rounded-full border text-xs font-semibold inline-flex items-center justify-center gap-1 cursor-pointer ${
                hasCustomFilter
                  ? "bg-[var(--accent-soft)] border-[var(--accent)]/30 text-[var(--accent)]"
                  : "bg-[var(--surface-1)] border-[var(--line)] text-[var(--ink-2)]"
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Filtros</span>
            </button>

            <button
              type="button"
              onClick={() => setSeed((s) => s + 1)}
              className="h-8 px-3 rounded-full bg-[var(--accent)] text-[var(--accent-ink)] text-xs font-semibold inline-flex items-center gap-1.5 hover:brightness-110 transition cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Sortear</span>
            </button>
          </div>
        </div>

        {/* Weather Popover */}
        {popover === "weather" && (
          <div className="absolute left-0 top-[82px] z-30 studio-card p-4 w-[min(320px,calc(100vw-28px))] shadow-[var(--shadow-float)] space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--accent)]">
                  Pelotas, RS
                </p>
                <p className="text-xs text-[var(--ink-2)] truncate">{liveSummary}</p>
              </div>
              <button
                type="button"
                onClick={onRefreshWeather}
                className="text-xs font-semibold text-[var(--accent)] inline-flex items-center gap-1 shrink-0 cursor-pointer"
              >
                <RefreshCw className="w-3 h-3" />
                Atualizar
              </button>
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {(["calor", "ameno", "frio"] as WeatherBand[]).map((w) => (
                <button
                  key={w}
                  type="button"
                  onClick={() => {
                    onChangeWeather(w);
                    setPopover(null);
                  }}
                  className={`h-9 rounded-xl text-xs font-semibold capitalize cursor-pointer ${
                    weather === w
                      ? "bg-[var(--accent)] text-[var(--accent-ink)]"
                      : "bg-[var(--surface-2)] text-[var(--ink)]"
                  }`}
                >
                  {w}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={onToggleRain}
              className={`w-full h-9 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                rain
                  ? "bg-[var(--accent)] text-[var(--accent-ink)]"
                  : "bg-[var(--surface-2)] text-[var(--ink)]"
              }`}
            >
              <CloudRain className="w-3.5 h-3.5" />
              <span>{rain ? "Chuva ativa (sem camurça)" : "Marcar dia de chuva"}</span>
            </button>
          </div>
        )}

        {/* Filters Popover */}
        {popover === "filters" && (
          <div className="absolute right-0 sm:left-40 top-[82px] z-30 studio-card p-4 w-72 shadow-[var(--shadow-float)] space-y-2.5 text-xs">
            <div className="flex items-center justify-between">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--ink-2)]">
                Filtros das sugestões
              </p>
              <button
                type="button"
                onClick={() => setPopover(null)}
                aria-label="Fechar filtros"
                className="w-6 h-6 rounded-full hover:bg-[var(--surface-2)] flex items-center justify-center cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <label className="flex items-center gap-2.5 cursor-pointer py-0.5">
              <input
                type="checkbox"
                checked={cleanOnly}
                onChange={(e) => setCleanOnly(e.target.checked)}
                className="w-4 h-4 accent-[var(--accent)]"
              />
              <span>Só peças limpas (fora do cesto)</span>
            </label>
            <label className="flex items-center gap-2.5 cursor-pointer py-0.5">
              <input
                type="checkbox"
                checked={hideReview}
                onChange={(e) => setHideReview(e.target.checked)}
                className="w-4 h-4 accent-[var(--accent)]"
              />
              <span>Ocultar peças em Revisão / Doar</span>
            </label>
          </div>
        )}
      </div>

      {/* Compact Anchor Notice */}
      {anchorPiece && (
        <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-2xl bg-[var(--accent-soft)] border border-[var(--accent)]/20 text-xs">
          <div className="flex items-center gap-2.5 min-w-0">
            {photoUrls[anchorPiece.id] && (
              <img
                src={photoUrls[anchorPiece.id]}
                alt={anchorPiece.id}
                className="w-8 h-10 rounded-lg object-contain bg-[var(--surface-1)] p-0.5 shrink-0"
              />
            )}
            <div className="min-w-0">
              <p className="font-semibold text-[var(--ink)] truncate">
                Looks com <span className="font-mono text-[var(--accent)]">{anchorPiece.id}</span> · {anchorPiece.name}
              </p>
              {relaxedNotice && <p className="text-[11px] text-[var(--ink-2)] line-clamp-1">{relaxedNotice}</p>}
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenAnchorPicker}
            className="h-7 px-2.5 rounded-full bg-[var(--surface-1)] text-[var(--ink)] font-semibold shrink-0 cursor-pointer"
          >
            Trocar
          </button>
        </div>
      )}

      {/* Thermal Amplitude Notice */}
      {showAmplitude && todayForecast && (
        <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[var(--warn-soft)] text-[var(--warn)] text-xs font-medium">
          <span className="truncate">
            Pelotas {todayForecast.min}°→{todayForecast.max}°: vale levar 2ª camada.
          </span>
          <button
            type="button"
            onClick={() => onChangeWeather("ameno")}
            className="px-2.5 py-1 rounded-full bg-[var(--surface-1)] text-[var(--ink)] font-semibold shrink-0 cursor-pointer"
          >
            c/ camada
          </button>
        </div>
      )}

      {/* Outfit Cards Grid */}
      {recs.length === 0 ? (
        <div className="studio-card p-10 text-center space-y-2">
          <p className="font-semibold text-[var(--ink)]">
            Nenhuma combinação limpa encontrada para esse filtro.
          </p>
          <p className="text-sm text-[var(--ink-2)]">
            Tente liberar peças em revisão, ajustar o clima ou esvaziar o cesto de lavar.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {recs.map((r, idx) => {
            const expanded = Boolean(expandedCards[idx]);
            const shortBelt = r.ev.belt.id
              ? `Cinto ${r.ev.belt.id}`
              : r.ev.belt.label.split("(")[0].trim();

            return (
              <article
                key={`${r.t.id}-${r.b.id}-${r.s.id}-${idx}`}
                className="studio-card p-3 sm:p-4 flex flex-col gap-3"
              >
                {/* Minimal Editorial Card Header */}
                <div className="flex items-center justify-between gap-2 px-0.5">
                  <h2 className="font-serif text-[18px] sm:text-lg font-semibold leading-snug text-[var(--ink)] truncate">
                    {r.title}
                  </h2>
                  <span
                    className={`px-2 py-0.5 rounded-full text-xs font-bold tabular-nums shrink-0 ${
                      r.ev.score >= 85
                        ? "bg-[var(--ok-soft)] text-[var(--ok)]"
                        : "bg-[var(--surface-2)] text-[var(--ink-2)]"
                    }`}
                  >
                    {r.ev.score}
                  </span>
                </div>

                {/* Spacious Unobstructed Studio Flat-Lay Composition */}
                <LookFlatLay
                  t={r.t}
                  layer={r.layer}
                  b={r.b}
                  s={r.s}
                  photoUrls={photoUrls}
                  anchorId={anchorId}
                  onSlotClick={(_slot, piece) => {
                    if (piece) onInspectPiece(piece.id);
                  }}
                  onQuickSwap={(slot) => handleQuickSwap(idx, slot)}
                />

                {/* Quiet Progressive-Disclosure Summary Line */}
                <div className="px-0.5">
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedCards((prev) => ({ ...prev, [idx]: !prev[idx] }))
                    }
                    className="w-full flex items-center justify-between gap-2 text-xs text-[var(--ink-2)] hover:text-[var(--ink)] py-0.5 cursor-pointer"
                  >
                    <span className="truncate">
                      <span className="font-medium text-[var(--ink)]">{shortBelt}</span>
                      <span className="mx-1.5 opacity-40">·</span>
                      <span className="font-mono text-[11px]">
                        {[r.t.id, r.layer?.id, r.b.id, r.s.id].filter(Boolean).join(" + ")}
                      </span>
                    </span>
                    <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-[var(--accent)] shrink-0">
                      <span>{expanded ? "Menos" : "Detalhes"}</span>
                      {expanded ? (
                        <ChevronUp className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5" />
                      )}
                    </span>
                  </button>

                  {expanded && (
                    <div className="mt-2 rounded-xl bg-[var(--surface-2)] px-3 py-2 text-xs text-[var(--ink)] space-y-1">
                      <p>
                        <strong className="text-[var(--accent)]">Cinto:</strong> {r.ev.belt.label}
                      </p>
                      {r.tip && <p className="text-[var(--ink-2)]">{r.tip}</p>}
                    </div>
                  )}
                </div>

                {/* Clean Touch-Friendly Action Row */}
                <div className="flex items-center gap-1.5 mt-auto">
                  <button
                    type="button"
                    onClick={() => onMarkWorn(r, CONTEXT_LABELS[ctx])}
                    className="flex-1 h-10 rounded-xl bg-[var(--accent)] text-[var(--accent-ink)] text-xs sm:text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 hover:brightness-110 transition cursor-pointer"
                  >
                    <Check className="w-4 h-4" />
                    <span>Usar hoje</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onEditInBuilder(r)}
                    className="h-10 px-3 rounded-xl bg-[var(--surface-2)] hover:bg-[var(--surface-3)] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer text-[var(--ink)]"
                  >
                    <Layers className="w-3.5 h-3.5 text-[var(--accent)]" />
                    <span>Montar</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onCastToTv(r, CONTEXT_LABELS[ctx])}
                    title="Mostrar na TV Samsung"
                    aria-label="Mostrar look na TV Samsung"
                    className="w-10 h-10 rounded-xl bg-[var(--surface-2)] hover:bg-[var(--surface-3)] inline-flex items-center justify-center cursor-pointer text-[var(--accent)] shrink-0"
                  >
                    <Tv className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onSaveToLookbook({
                        titulo: r.title,
                        contexto: CONTEXT_LABELS[ctx],
                        cima: r.t.id,
                        camada: r.layer ? `${r.layer.id} (${r.layer.name})` : r.ev.belt.label,
                        baixo: r.b.id,
                        calcado: r.s.id,
                        motivo: r.tip || r.ev.notes[0] || "",
                      })
                    }
                    title="Salvar no Lookbook"
                    aria-label="Salvar no Lookbook"
                    className="w-10 h-10 rounded-xl bg-[var(--surface-2)] hover:bg-[var(--surface-3)] inline-flex items-center justify-center cursor-pointer text-[var(--ink)] shrink-0"
                  >
                    <BookmarkPlus className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onOpenCard(
                        r,
                        `${weatherLabel}${rain ? " · Chuva" : ""} — ${r.t.id} + ${r.layer ? r.layer.id + " + " : ""}${r.b.id} + ${r.s.id}`,
                        `GUARDA-ROUPA / ${CONTEXT_LABELS[ctx]}`
                      )
                    }
                    title="Exportar card editorial"
                    aria-label="Exportar card editorial"
                    className="w-10 h-10 rounded-xl bg-[var(--surface-2)] hover:bg-[var(--surface-3)] inline-flex items-center justify-center cursor-pointer text-[var(--ink-2)] shrink-0"
                  >
                    <ImageIcon className="w-4 h-4" />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
