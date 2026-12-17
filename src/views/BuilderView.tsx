import { useEffect, useRef, useState } from "react";
import {
  BookmarkPlus,
  Check,
  ChevronLeft,
  ChevronRight,
  Dices,
  Image as ImageIcon,
  Trash2,
  Video,
} from "lucide-react";
import { PieceTile } from "../components/PieceTile";
import type { SaveLookDraft } from "../components/SaveLookModal";
import {
  evaluateOutfit,
  explainIncompatibility,
  generateOutfitTitle,
  isBaseTop,
  isBottom,
  isLayer,
  isShoe,
  recommendDaily,
} from "../lib/engine";
import type { ContextKey, OutfitRec, Piece, SavedFavoriteLook } from "../lib/types";

interface BuilderViewProps {
  pieces: Piece[];
  photoUrls: Record<string, string>;
  favorites: SavedFavoriteLook[];
  initialSelection: SavedFavoriteLook | null;
  onMarkWorn: (rec: OutfitRec, ctxLabel: string) => void;
  onSaveToLookbook: (draft: SaveLookDraft) => void;
  onDeleteFavorite: (idx: number) => void;
  onOpenCard: (rec: OutfitRec, subtitle: string, kicker: string) => void;
  onInspectPiece: (id: string) => void;
  onNotify: (msg: string) => void;
}

export function BuilderView({
  pieces,
  photoUrls,
  favorites,
  initialSelection,
  onMarkWorn,
  onSaveToLookbook,
  onDeleteFavorite,
  onOpenCard,
  onInspectPiece,
  onNotify,
}: BuilderViewProps) {
  const [selT, setSelT] = useState("C17");
  const [selL, setSelL] = useState<string | null>(null);
  const [selB, setSelB] = useState("P04");
  const [selS, setSelS] = useState("S07");
  const [randMode, setRandMode] = useState<string>("dia");
  const [topFilter, setTopFilter] = useState<"all" | "compat" | "clean">("all");
  const [botFilter, setBotFilter] = useState<"all" | "compat" | "clean">("all");

  const rowTRef = useRef<HTMLDivElement>(null);
  const rowLRef = useRef<HTMLDivElement>(null);
  const rowBRef = useRef<HTMLDivElement>(null);
  const rowSRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!initialSelection) return;
    if (initialSelection.T) setSelT(initialSelection.T);
    setSelL(initialSelection.L || null);
    if (initialSelection.B) setSelB(initialSelection.B);
    if (initialSelection.S) setSelS(initialSelection.S);
  }, [initialSelection]);

  // Auto-center selected items in carousels
  useEffect(() => {
    const pairs: [React.RefObject<HTMLDivElement | null>, string | null][] = [
      [rowTRef, selT],
      [rowLRef, selL || "__none__"],
      [rowBRef, selB],
      [rowSRef, selS],
    ];
    pairs.forEach(([ref, id]) => {
      if (!ref.current || !id) return;
      const el = ref.current.querySelector(`[data-piece-id="${id}"]`) as HTMLElement | null;
      el?.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
    });
  }, [selT, selL, selB, selS]);

  const byId = Object.fromEntries(pieces.map((p) => [p.id, p]));
  const curT = byId[selT] || null;
  const curL = selL ? byId[selL] || null : null;
  const curB = byId[selB] || null;
  const curS = byId[selS] || null;

  const allTops = pieces.filter((p) => isBaseTop(p) && p.decisao !== "Doar");
  const allLayers = pieces.filter((p) => isLayer(p) && p.decisao !== "Doar");
  const allBottoms = pieces.filter((p) => isBottom(p) && p.decisao !== "Doar");
  const allShoes = pieces.filter((p) => isShoe(p) && p.decisao !== "Doar");

  const tops = allTops.filter((p) => {
    if (topFilter === "clean" && p.in_laundry) return false;
    if (topFilter === "compat" && curB && explainIncompatibility(curT, curB, curS, curL, "T", p)) return false;
    return true;
  });

  const bottoms = allBottoms.filter((p) => {
    if (botFilter === "clean" && p.in_laundry) return false;
    if (botFilter === "compat" && curT && explainIncompatibility(curT, curB, curS, curL, "B", p)) return false;
    return true;
  });

  const ev = evaluateOutfit(curT, curB, curS, curL);

  function handleRandomize() {
    const weather = randMode === "frio" ? "frio" : "ameno";
    const ctx = (randMode === "frio" ? "dia" : randMode) as ContextKey;
    const recs = recommendDaily(
      pieces,
      { ctx, weather, cleanOnly: true, hideReview: true, seedOffset: Math.floor(Math.random() * 200) },
      1
    );
    if (recs[0]) {
      setSelT(recs[0].t.id);
      setSelL(recs[0].layer?.id || null);
      setSelB(recs[0].b.id);
      setSelS(recs[0].s.id);
    } else {
      onNotify("Nenhuma combinação encontrada para este modo.");
    }
  }

  function scrollRow(ref: React.RefObject<HTMLDivElement | null>, dir: number) {
    if (!ref.current) return;
    ref.current.scrollBy({ left: ref.current.clientWidth * 0.72 * dir, behavior: "smooth" });
  }

  const verdictTiles = [
    curT ? { label: "Base", piece: curT } : null,
    curL ? { label: "2ª Camada", piece: curL } : null,
    curB ? { label: "Baixo", piece: curB } : null,
    curS ? { label: "Calçado", piece: curS } : null,
  ].filter(Boolean) as { label: string; piece: Piece }[];

  const currentRec: OutfitRec | null =
    curT && curB && curS
      ? {
          t: curT,
          layer: curL,
          b: curB,
          s: curS,
          ev,
          tip: ev.layerTip || ev.notes[0] || "",
          title: generateOutfitTitle(curT, curB, curL),
        }
      : null;

  function renderCarouselCard(
    p: Piece,
    selected: boolean,
    slot: "T" | "L" | "B" | "S",
    onPick: () => void
  ) {
    const reason = explainIncompatibility(curT, curB, curS, curL, slot, p);
    const isCutout = Boolean(p.photo_path && /\.(webp|png)(\?|$)/i.test(p.photo_path));
    const isContain = isCutout || p.fit_mode === "contain" || (p.fit_mode === "auto" && /^[SA]/.test(p.id));
    const url = photoUrls[p.id];
    return (
      <button
        key={p.id}
        type="button"
        data-piece-id={p.id}
        onClick={() => {
          onPick();
          if (reason) onNotify(`${p.id}: ${reason}`);
        }}
        className={`flex-none w-24 sm:w-28 snap-start rounded-xl overflow-hidden text-left border-2 transition cursor-pointer relative ${
          selected
            ? "border-[var(--accent)] ring-2 ring-[var(--accent)]/30"
            : "border-transparent bg-[var(--surface-2)]"
        } ${reason ? "opacity-40" : ""}`}
      >
        <div className={`relative aspect-[3/4] w-full ${isContain ? "studio-mat" : "bg-[var(--surface-2)]"}`}>
          {url ? (
            <img
              src={url}
              alt={p.name}
              loading="lazy"
              className={`w-full h-full ${
                isCutout
                  ? "object-contain p-1 cutout-img"
                  : isContain
                    ? "object-contain p-1.5"
                    : "object-cover object-[center_22%]"
              }`}
            />
          ) : (
            <div
              className="w-full h-full flex items-center justify-center font-mono text-xs font-bold text-white"
              style={{ backgroundColor: p.hex }}
            >
              {p.id}
            </div>
          )}
          {p.in_laundry && (
            <span className="absolute top-1 right-1 px-1 py-0.5 rounded bg-[var(--bad)] text-white text-[9px] font-bold">
              Cesto
            </span>
          )}
        </div>
        <div className="px-1.5 py-1 bg-[var(--surface-1)]">
          <p className="font-mono text-[10px] font-bold text-[var(--ink)] truncate">{p.id}</p>
          <p className="text-[11px] text-[var(--ink-2)] truncate">{p.name}</p>
        </div>
      </button>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-serif text-2xl sm:text-3xl font-semibold">Montador 3 Camadas</h2>
          <p className="text-xs sm:text-sm text-[var(--ink-2)]">
            Combine base, sobrecamisa ou tricô, calça e calçado com avaliação de alto contraste ao vivo.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <select
            value={randMode}
            onChange={(e) => setRandMode(e.target.value)}
            className="h-9 px-3 rounded-xl bg-[var(--surface-1)] border border-[var(--line)] text-xs font-semibold"
          >
            <option value="dia">Sortear: Dia a dia</option>
            <option value="consultorio">Sortear: Consultório</option>
            <option value="uti">Sortear: Trajeto UTI</option>
            <option value="video">Sortear: Vídeo</option>
            <option value="noite">Sortear: Noite</option>
            <option value="frio">Sortear: Frio c/ 2ª camada</option>
          </select>
          <button
            type="button"
            onClick={handleRandomize}
            className="h-9 px-3.5 rounded-xl bg-[var(--accent)] text-[var(--accent-ink)] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Dices className="w-4 h-4" />
            <span>Sortear</span>
          </button>
        </div>
      </div>

      {/* Mobile Sticky Verdict Strip (avoids blind scrolling on <960px!) */}
      <div className="lg:hidden sticky top-[68px] z-30 studio-card px-3 py-2 flex items-center justify-between gap-2 shadow-[var(--shadow-float)]">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {verdictTiles.map((vt) => (
            <button
              key={vt.piece.id}
              type="button"
              onClick={() => onInspectPiece(vt.piece.id)}
              className="w-9 h-11 rounded-lg overflow-hidden studio-mat shrink-0 border border-[var(--line)]"
            >
              {photoUrls[vt.piece.id] && (
                <img
                  src={photoUrls[vt.piece.id]}
                  alt={vt.piece.id}
                  className="w-full h-full object-contain p-0.5"
                />
              )}
            </button>
          ))}
          <div className="pl-1">
            <p className="font-mono text-[11px] font-bold text-[var(--ink)]">
              {verdictTiles.map((x) => x.piece.id).join("+")}
            </p>
            <p
              className={`text-[11px] font-bold ${
                ev.status === "ok"
                  ? "text-[var(--ok)]"
                  : ev.status === "warn"
                    ? "text-[var(--warn)]"
                    : "text-[var(--bad)]"
              }`}
            >
              {ev.score}/100 · {ev.headline}
            </p>
          </div>
        </div>
        {currentRec && (
          <button
            type="button"
            onClick={() => onMarkWorn(currentRec, "Montador")}
            className="h-8 px-3 rounded-lg bg-[var(--accent)] text-[var(--accent-ink)] text-xs font-semibold shrink-0 cursor-pointer"
          >
            Usei
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_360px] gap-5 items-start">
        {/* Left: 4 Carousels */}
        <div className="space-y-3.5">
          {/* 1. Base Top */}
          <div className="studio-card p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-bold">1. Base</h3>
                <span className="font-mono text-xs px-2 py-0.5 rounded-md bg-[var(--surface-2)]">
                  {curT ? `${curT.id} · ${curT.color}` : "–"}
                </span>
              </div>
              <div className="flex items-center gap-1">
                {(["all", "compat", "clean"] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setTopFilter(f)}
                    className={`px-2 py-1 rounded-lg text-[11px] font-semibold cursor-pointer ${
                      topFilter === f
                        ? "bg-[var(--accent)] text-[var(--accent-ink)]"
                        : "bg-[var(--surface-2)] text-[var(--ink-2)]"
                    }`}
                  >
                    {f === "all" ? "Todas" : f === "compat" ? "Compatíveis" : "Limpas"}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => scrollRow(rowTRef, -1)}
                  className="w-7 h-7 rounded-lg bg-[var(--surface-2)] flex items-center justify-center ml-1 cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => scrollRow(rowTRef, 1)}
                  className="w-7 h-7 rounded-lg bg-[var(--surface-2)] flex items-center justify-center cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div ref={rowTRef} className="flex gap-2.5 overflow-x-auto snap-x pb-1 no-scrollbar">
              {tops.map((p) => renderCarouselCard(p, selT === p.id, "T", () => setSelT(p.id)))}
            </div>
          </div>

          {/* 2. Layer */}
          <div className="studio-card p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-bold">2. 2ª Camada (opcional)</h3>
                <span className="font-mono text-xs px-2 py-0.5 rounded-md bg-[var(--surface-2)]">
                  {curL ? `${curL.id} · ${curL.color}` : "Nenhuma"}
                </span>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => scrollRow(rowLRef, -1)}
                  className="w-7 h-7 rounded-lg bg-[var(--surface-2)] flex items-center justify-center cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => scrollRow(rowLRef, 1)}
                  className="w-7 h-7 rounded-lg bg-[var(--surface-2)] flex items-center justify-center cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div ref={rowLRef} className="flex gap-2.5 overflow-x-auto snap-x pb-1 no-scrollbar">
              <button
                type="button"
                data-piece-id="__none__"
                onClick={() => setSelL(null)}
                className={`flex-none w-24 sm:w-28 snap-start rounded-xl overflow-hidden border-2 cursor-pointer flex flex-col justify-between bg-[var(--surface-2)] ${
                  !selL ? "border-[var(--accent)] ring-2 ring-[var(--accent)]/30" : "border-transparent"
                }`}
              >
                <div className="aspect-[3/4] flex items-center justify-center text-xs font-semibold text-[var(--ink-2)] p-2 text-center">
                  Sem 2ª camada
                </div>
                <div className="px-1.5 py-1 bg-[var(--surface-1)] text-left">
                  <p className="font-mono text-[10px] font-bold">Nenhuma</p>
                  <p className="text-[11px] text-[var(--ink-2)]">Só base</p>
                </div>
              </button>
              {allLayers.map((p) => renderCarouselCard(p, selL === p.id, "L", () => setSelL(p.id)))}
            </div>
          </div>

          {/* 3. Bottom */}
          <div className="studio-card p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-bold">3. Parte de baixo</h3>
                <span className="font-mono text-xs px-2 py-0.5 rounded-md bg-[var(--surface-2)]">
                  {curB ? `${curB.id} · ${curB.color}` : "–"}
                </span>
              </div>
              <div className="flex items-center gap-1">
                {(["all", "compat", "clean"] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setBotFilter(f)}
                    className={`px-2 py-1 rounded-lg text-[11px] font-semibold cursor-pointer ${
                      botFilter === f
                        ? "bg-[var(--accent)] text-[var(--accent-ink)]"
                        : "bg-[var(--surface-2)] text-[var(--ink-2)]"
                    }`}
                  >
                    {f === "all" ? "Todas" : f === "compat" ? "Compatíveis" : "Limpas"}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => scrollRow(rowBRef, -1)}
                  className="w-7 h-7 rounded-lg bg-[var(--surface-2)] flex items-center justify-center ml-1 cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => scrollRow(rowBRef, 1)}
                  className="w-7 h-7 rounded-lg bg-[var(--surface-2)] flex items-center justify-center cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div ref={rowBRef} className="flex gap-2.5 overflow-x-auto snap-x pb-1 no-scrollbar">
              {bottoms.map((p) => renderCarouselCard(p, selB === p.id, "B", () => setSelB(p.id)))}
            </div>
          </div>

          {/* 4. Shoes */}
          <div className="studio-card p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-bold">4. Calçado</h3>
                <span className="font-mono text-xs px-2 py-0.5 rounded-md bg-[var(--surface-2)]">
                  {curS ? `${curS.id} · ${curS.color}` : "–"}
                </span>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => scrollRow(rowSRef, -1)}
                  className="w-7 h-7 rounded-lg bg-[var(--surface-2)] flex items-center justify-center cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => scrollRow(rowSRef, 1)}
                  className="w-7 h-7 rounded-lg bg-[var(--surface-2)] flex items-center justify-center cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div ref={rowSRef} className="flex gap-2.5 overflow-x-auto snap-x pb-1 no-scrollbar">
              {allShoes.map((p) => renderCarouselCard(p, selS === p.id, "S", () => setSelS(p.id)))}
            </div>
          </div>
        </div>

        {/* Right: Sticky Verdict Panel */}
        <aside className="studio-card p-4 space-y-3.5 lg:sticky lg:top-[124px]">
          <div className={`grid gap-2 ${verdictTiles.length === 4 ? "grid-cols-2" : "grid-cols-3"}`}>
            {verdictTiles.map((vt) => (
              <PieceTile
                key={vt.piece.id}
                piece={vt.piece}
                photoUrl={photoUrls[vt.piece.id]}
                slotLabel={vt.label}
                onInspect={onInspectPiece}
              />
            ))}
          </div>

          <div className="flex items-center justify-between gap-2">
            <span
              className={`px-2.5 py-1 rounded-full text-xs font-bold tabular-nums ${
                ev.status === "ok"
                  ? "bg-[var(--ok-soft)] text-[var(--ok)]"
                  : ev.status === "warn"
                    ? "bg-[var(--warn-soft)] text-[var(--warn)]"
                    : "bg-[var(--bad-soft)] text-[var(--bad)]"
              }`}
            >
              Nota {ev.score}/100
            </span>
            <span
              className={`px-2.5 py-1 rounded-full text-xs font-semibold inline-flex items-center gap-1 ${
                ev.videoSafe
                  ? "bg-[var(--ok-soft)] text-[var(--ok)]"
                  : "bg-[var(--warn-soft)] text-[var(--warn)]"
              }`}
            >
              <Video className="w-3 h-3" />
              {ev.videoSafe ? "OK p/ Vídeo" : "Atenção Vídeo"}
            </span>
          </div>

          <h3
            className={`font-serif text-2xl font-semibold ${
              ev.status === "ok"
                ? "text-[var(--ok)]"
                : ev.status === "warn"
                  ? "text-[var(--warn)]"
                  : "text-[var(--bad)]"
            }`}
          >
            {ev.headline}
          </h3>

          <div className="rounded-xl bg-[var(--surface-2)] px-3 py-2 text-xs">
            <strong className="text-[var(--accent)]">Cinto:</strong> {ev.belt.label}
          </div>

          <ul className="space-y-1 text-xs text-[var(--ink-2)] list-disc pl-4">
            {ev.issues.map((m, i) => (
              <li key={`i-${i}`} className="text-[var(--bad)] font-medium">
                {m}
              </li>
            ))}
            {ev.warnings.map((m, i) => (
              <li key={`w-${i}`} className="text-[var(--warn)] font-medium">
                {m}
              </li>
            ))}
            {ev.notes.map((m, i) => (
              <li key={`n-${i}`}>{m}</li>
            ))}
          </ul>

          <div className="flex flex-wrap gap-2">
            {currentRec && (
              <>
                <button
                  type="button"
                  onClick={() => onMarkWorn(currentRec, "Montador")}
                  className="flex-1 h-9 px-3 rounded-xl bg-[var(--accent)] text-[var(--accent-ink)] text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>Usei hoje</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onOpenCard(
                      currentRec,
                      `${ev.headline} · ${ev.notes[0] || "Combinação personalizada"}`,
                      "GUARDA-ROUPA / MONTADOR"
                    )
                  }
                  className="h-9 px-3 rounded-xl bg-[var(--surface-2)] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <ImageIcon className="w-3.5 h-3.5" />
                  <span>Card</span>
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => {
                onSaveToLookbook({
                  titulo: currentRec?.title || [selT, selB].filter(Boolean).join(" + "),
                  contexto: "Dia a dia",
                  cima: selT,
                  camada: selL ? `${selL} (${curL?.name || ""})` : ev.belt.label,
                  baixo: selB,
                  calcado: selS,
                  motivo: ev.notes[0] || ev.headline,
                });
              }}
              className="h-9 px-3 rounded-xl bg-[var(--surface-2)] hover:bg-[var(--surface-3)] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <BookmarkPlus className="w-3.5 h-3.5" />
              <span>Lookbook</span>
            </button>
          </div>

          {favorites.length > 0 && (
            <div className="pt-3 border-t border-[var(--line)] space-y-1.5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--ink-2)]">
                Favoritos ({favorites.length})
              </p>
              {favorites.map((f, i) => (
                <div key={i} className="flex items-center justify-between text-xs py-1 border-b border-[var(--line)] last:border-0">
                  <button
                    type="button"
                    onClick={() => {
                      setSelT(f.T);
                      setSelL(f.L);
                      setSelB(f.B);
                      setSelS(f.S);
                    }}
                    className="font-mono font-semibold hover:text-[var(--accent)] cursor-pointer"
                  >
                    {[f.T, f.L, f.B, f.S].filter(Boolean).join(" + ")}
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteFavorite(i)}
                    className="text-[var(--ink-3)] hover:text-[var(--bad)] cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
