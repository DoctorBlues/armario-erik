import { useEffect, useState } from "react";
import {
  Activity,
  BookmarkPlus,
  Check,
  ChevronDown,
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
import { PieceTile } from "../components/PieceTile";
import type { SaveLookDraft } from "../components/SaveLookModal";
import {
  CONTEXT_HINTS,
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

const CTX_ITEMS: { key: ContextKey; label: string; icon: typeof Stethoscope }[] = [
  { key: "consultorio", label: "Consultório", icon: Stethoscope },
  { key: "uti", label: "Plantão / Hospital", icon: Activity },
  { key: "video", label: "Vídeo", icon: Video },
  { key: "dia", label: "Dia a dia", icon: Coffee },
  { key: "noite", label: "Noite", icon: Moon },
  { key: "fimdesemana", label: "Fim de semana", icon: Trophy },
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

  const anchorPiece = anchorId ? pieces.find((p) => p.id === anchorId) || null : null;

  useEffect(() => {
    const res = recommendWithAnchor(
      pieces,
      { ctx, weather, rain, jaleco, cleanOnly, hideReview, recentIds, seedOffset: seed, anchorId },
      3
    );
    setRecs(res.recs);
    setRelaxedNotice(res.relaxedNotice);
  }, [pieces, ctx, weather, rain, jaleco, cleanOnly, hideReview, recentIds, seed, anchorId]);

  function handleQuickSwap(recIdx: number, slot: "t" | "layer" | "b" | "s") {
    const cur = recs[recIdx];
    if (!cur) return;
    const next = quickSwapPiece(pieces, cur, slot, {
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

  return (
    <div className="space-y-4">
      {/* Compact Studio Control Toolbar (keeps outfits above the fold!) */}
      <div className="studio-card p-3 sm:p-3.5 space-y-2.5">
        <div className="flex items-center justify-between gap-2.5">
          {/* Context Horizontal Rail */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar flex-1 py-0.5">
            {CTX_ITEMS.map(({ key, label, icon: Icon }) => {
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
                      ? "bg-[var(--accent)] text-[var(--accent-ink)] border-[var(--accent)]"
                      : "bg-[var(--surface-2)]/70 border-transparent text-[var(--ink-2)] hover:text-[var(--ink)] hover:bg-[var(--surface-2)]"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => setSeed((s) => s + 1)}
            className="flex-none h-9 px-3.5 rounded-full bg-[var(--accent)] text-[var(--accent-ink)] text-xs sm:text-[13px] font-semibold inline-flex items-center gap-1.5 hover:brightness-110 transition cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Novas opções</span>
            <span className="sm:hidden">Sortear</span>
          </button>
        </div>

        {/* Inline Weather Pill + Filters Pill + Context Hint */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--line)] relative">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setPopover((p) => (p === "weather" ? null : "weather"))}
              className="h-8 px-3 rounded-full bg-[var(--surface-2)] hover:bg-[var(--surface-3)] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer tabular-nums"
            >
              <Thermometer className="w-3.5 h-3.5 text-[var(--accent)]" />
              <span>
                {liveTemp} · {weatherLabel}
                {rain ? " · Chuva" : ""}
              </span>
              <ChevronDown className="w-3.5 h-3.5 opacity-60" />
            </button>

            <button
              type="button"
              onClick={() => setPopover((p) => (p === "filters" ? null : "filters"))}
              className="h-8 px-3 rounded-full bg-[var(--surface-2)] hover:bg-[var(--surface-3)] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-[var(--accent)]" />
              <span>
                {cleanOnly ? "Só limpas" : "Todas"} · {hideReview ? "Sem revisão" : "Com revisão"}
              </span>
              <ChevronDown className="w-3.5 h-3.5 opacity-60" />
            </button>

            <button
              type="button"
              onClick={onOpenAnchorPicker}
              className={`h-8 px-3 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer border transition ${
                anchorPiece
                  ? "bg-[var(--accent)] text-[var(--accent-ink)] border-[var(--accent)]"
                  : "bg-[var(--surface-2)] hover:bg-[var(--surface-3)] border-transparent text-[var(--ink)]"
              }`}
            >
              <Pin className="w-3.5 h-3.5" />
              <span>{anchorPiece ? `Peça fixa: ${anchorPiece.id}` : "Usar peça específica"}</span>
            </button>

            {anchorPiece && (
              <button
                type="button"
                onClick={() => onChangeAnchor(null)}
                title="Soltar peça fixa"
                className="h-8 px-2.5 rounded-full bg-[var(--bad-soft)] text-[var(--bad)] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Soltar</span>
              </button>
            )}

            {ctx === "video" && (
              <button
                type="button"
                onClick={() => setJaleco((j) => !j)}
                className={`h-8 px-3 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer border ${
                  jaleco
                    ? "bg-[var(--accent-soft)] border-[var(--accent)]/30 text-[var(--accent)]"
                    : "bg-[var(--surface-2)] border-transparent text-[var(--ink-2)]"
                }`}
              >
                <Video className="w-3.5 h-3.5" />
                <span>{jaleco ? "Com Jaleco Branco" : "Sem Jaleco"}</span>
              </button>
            )}
          </div>

          <span className="hidden lg:inline text-xs text-[var(--ink-2)]">
            {CONTEXT_HINTS[ctx]}
          </span>

          {/* Weather Popover */}
          {popover === "weather" && (
            <div className="absolute left-0 top-11 z-30 studio-card p-4 w-80 shadow-[var(--shadow-float)] space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--accent)]">
                    Pelotas, RS
                  </p>
                  <p className="text-xs text-[var(--ink-2)]">{liveSummary}</p>
                </div>
                <button
                  type="button"
                  onClick={onRefreshWeather}
                  className="text-xs font-semibold text-[var(--accent)] inline-flex items-center gap-1 cursor-pointer"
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
                <span>{rain ? "Chuva ativa (evitar camurça)" : "Marcar dia de chuva"}</span>
              </button>
            </div>
          )}

          {/* Filters Popover */}
          {popover === "filters" && (
            <div className="absolute left-0 sm:left-40 top-11 z-30 studio-card p-4 w-72 shadow-[var(--shadow-float)] space-y-2.5 text-xs">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--ink-2)]">
                Filtros de recomendação
              </p>
              <label className="flex items-center gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={cleanOnly}
                  onChange={(e) => setCleanOnly(e.target.checked)}
                  className="w-4 h-4 accent-[var(--accent)]"
                />
                <span>Só peças limpas (fora do cesto)</span>
              </label>
              <label className="flex items-center gap-2.5 cursor-pointer">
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
      </div>

      {/* Anchor Piece Notice */}
      {anchorPiece && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 rounded-xl bg-[var(--accent-soft)] border border-[var(--accent)]/20 text-xs">
          <div className="flex items-center gap-2.5">
            {photoUrls[anchorPiece.id] && (
              <img
                src={photoUrls[anchorPiece.id]}
                alt={anchorPiece.id}
                className="w-7 h-9 rounded-md object-contain bg-[var(--surface-1)] p-0.5 shrink-0"
              />
            )}
            <div>
              <p className="font-semibold text-[var(--ink)]">
                Montando looks em volta de <span className="font-mono text-[var(--accent)]">{anchorPiece.id}</span> · {anchorPiece.name}
                {anchorPiece.in_laundry && (
                  <span className="ml-1.5 px-1.5 py-0.5 rounded bg-[var(--bad)] text-white text-[10px]">
                    No cesto
                  </span>
                )}
              </p>
              {relaxedNotice && <p className="text-[var(--ink-2)] mt-0.5">{relaxedNotice}</p>}
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onOpenAnchorPicker}
              className="h-7 px-2.5 rounded-lg bg-[var(--surface-1)] text-[var(--ink)] font-semibold cursor-pointer"
            >
              Trocar peça
            </button>
            <button
              type="button"
              onClick={() => onChangeAnchor(null)}
              className="h-7 px-2.5 rounded-lg bg-[var(--surface-1)] text-[var(--ink-2)] font-semibold cursor-pointer"
            >
              Limpar
            </button>
          </div>
        </div>
      )}

      {/* Thermal Amplitude Notice */}
      {showAmplitude && todayForecast && (
        <div className="flex items-center justify-between gap-3 px-4 py-2.5 rounded-xl bg-[var(--warn-soft)] text-[var(--warn)] text-xs font-medium">
          <span>
            Amplitude térmica em Pelotas hoje ({todayForecast.min}°C → {todayForecast.max}°C): considere levar 2ª camada removível.
          </span>
          <button
            type="button"
            onClick={() => onChangeWeather("ameno")}
            className="px-3 py-1 rounded-full bg-[var(--surface-1)] text-[var(--ink)] font-semibold shrink-0 cursor-pointer"
          >
            Ver c/ 2ª camada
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
            const tiles: { label: string; slot: "t" | "layer" | "b" | "s"; piece: Piece }[] = [
              { label: "Base", slot: "t", piece: r.t },
              ...(r.layer ? [{ label: "2ª Camada", slot: "layer" as const, piece: r.layer }] : []),
              { label: "Baixo", slot: "b", piece: r.b },
              { label: "Calçado", slot: "s", piece: r.s },
            ];
            return (
              <article key={`${r.t.id}-${r.b.id}-${r.s.id}-${idx}`} className="studio-card p-4 flex flex-col gap-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-[0.1em] text-[var(--accent)]">
                      {CONTEXT_LABELS[ctx]} · {weatherLabel}
                      {rain ? " · Chuva" : ""}
                    </p>
                    <h2 className="font-serif text-lg font-semibold leading-snug text-[var(--ink)] mt-0.5">
                      {r.title}
                    </h2>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-full text-xs font-bold tabular-nums shrink-0 ${
                      r.ev.score >= 85
                        ? "bg-[var(--ok-soft)] text-[var(--ok)]"
                        : "bg-[var(--surface-2)] text-[var(--ink-2)]"
                    }`}
                  >
                    {r.ev.score}/100
                  </span>
                </div>

                {/* Balanced 3-up or 2x2 compact grid */}
                <div
                  className={`grid gap-2 ${
                    tiles.length === 4 ? "grid-cols-2 sm:grid-cols-4 md:grid-cols-2" : "grid-cols-3"
                  }`}
                >
                  {tiles.map((tile) => (
                    <PieceTile
                      key={tile.slot}
                      piece={tile.piece}
                      photoUrl={photoUrls[tile.piece.id]}
                      slotLabel={tile.piece.id === anchorId ? `${tile.label} · Fixa` : tile.label}
                      onInspect={onInspectPiece}
                      onQuickSwap={tile.piece.id === anchorId ? undefined : () => handleQuickSwap(idx, tile.slot)}
                    />
                  ))}
                </div>

                <div className="rounded-xl bg-[var(--surface-2)] px-3 py-2 text-xs text-[var(--ink)] space-y-1">
                  <p>
                    <strong className="text-[var(--accent)]">Cinto:</strong> {r.ev.belt.label}
                  </p>
                  {r.tip && <p className="text-[var(--ink-2)]">{r.tip}</p>}
                </div>

                <div className="flex items-center gap-2 mt-auto pt-1">
                  <button
                    type="button"
                    onClick={() => onMarkWorn(r, CONTEXT_LABELS[ctx])}
                    className="flex-1 h-9 rounded-xl bg-[var(--accent)] text-[var(--accent-ink)] text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:brightness-110 transition cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>Vou usar hoje</span>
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
                    className="h-9 px-3 rounded-xl bg-[var(--surface-2)] hover:bg-[var(--surface-3)] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <ImageIcon className="w-3.5 h-3.5" />
                    <span>Card</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onCastToTv(r, CONTEXT_LABELS[ctx])}
                    title="Mostrar na TV Samsung"
                    aria-label="Mostrar look na TV Samsung"
                    className="h-9 px-2.5 rounded-xl bg-[var(--surface-2)] hover:bg-[var(--surface-3)] text-xs font-semibold inline-flex items-center justify-center cursor-pointer text-[var(--accent)]"
                  >
                    <Tv className="w-3.5 h-3.5" />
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
                    className="h-9 px-2.5 rounded-xl bg-[var(--surface-2)] hover:bg-[var(--surface-3)] text-xs font-semibold inline-flex items-center justify-center cursor-pointer text-[var(--ink)]"
                  >
                    <BookmarkPlus className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onEditInBuilder(r)}
                    title="Abrir no Montador"
                    aria-label="Abrir no Montador"
                    className="h-9 px-2.5 rounded-xl hover:bg-[var(--surface-2)] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer text-[var(--ink-2)]"
                  >
                    <Layers className="w-3.5 h-3.5" />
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
