import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeftRight,
  BookmarkPlus,
  Check,
  ChevronLeft,
  ChevronRight,
  Columns2,
  Dices,
  Image as ImageIcon,
  RefreshCw,
  Trash2,
  Tv,
  Video,
  X,
} from "lucide-react";
import { PieceTile } from "../components/PieceTile";
import type { SaveLookDraft } from "../components/SaveLookModal";
import {
  compareOutfitsAB,
  evaluateOutfit,
  explainIncompatibility,
  formalityRegisterLabel,
  generateOutfitTitle,
  isBaseTop,
  isBottom,
  isLayer,
  isShoe,
  outfitFormalityScore,
  recommendDaily,
  suggestAlternativeForSlot,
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
  onCastLookToTv: (rec: OutfitRec, kicker?: string) => void;
  onCastABToTv: (a: SavedFavoriteLook, b: SavedFavoriteLook, silent?: boolean) => void;
  onClearTvCast: () => void;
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
  onCastLookToTv,
  onCastABToTv,
  onClearTvCast,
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

  // Visual A/B Comparator state: when compareA is set, Option A stays pinned while carousels edit Option B
  const [compareA, setCompareA] = useState<SavedFavoriteLook | null>(null);
  const [mirrorAbToTv, setMirrorAbToTv] = useState(false);

  // Live-mirror A/B updates onto Samsung TV whenever mirrorAbToTv is toggled on
  useEffect(() => {
    if (!mirrorAbToTv || !compareA) return;
    const timer = window.setTimeout(() => {
      onCastABToTv(compareA, { T: selT, L: selL, B: selB, S: selS }, true);
    }, 150);
    return () => window.clearTimeout(timer);
  }, [mirrorAbToTv, compareA, selT, selL, selB, selS, onCastABToTv]);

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
    setCompareA(null);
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

  const byId = useMemo(() => Object.fromEntries(pieces.map((p) => [p.id, p])), [pieces]);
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

  // Build Option A OutfitRec when comparing A/B
  const recA: OutfitRec | null = useMemo(() => {
    if (!compareA) return null;
    const t = byId[compareA.T];
    const l = compareA.L ? byId[compareA.L] || null : null;
    const b = byId[compareA.B];
    const s = byId[compareA.S];
    if (!t || !b || !s) return null;
    const evA = evaluateOutfit(t, b, s, l);
    return {
      t,
      layer: l,
      b,
      s,
      ev: evA,
      tip: evA.layerTip || evA.notes[0] || "",
      title: generateOutfitTitle(t, b, l),
    };
  }, [compareA, byId]);

  const abComparison = useMemo(() => {
    if (!recA || !currentRec) return null;
    return compareOutfitsAB(recA, currentRec);
  }, [recA, currentRec]);

  function startCompareAB() {
    if (!curT || !curB || !curS) return;
    const pinnedA: SavedFavoriteLook = { T: selT, L: selL, B: selB, S: selS };
    setCompareA(pinnedA);
    // Automatically seed Option B with the best contrasting shoe (e.g. Derby <-> Adidas) for instant comparison!
    const altShoe = suggestAlternativeForSlot(
      pieces,
      { t: curT, layer: curL, b: curB, s: curS },
      "S"
    );
    if (altShoe) {
      setSelS(altShoe.id);
      onNotify(`Comparando A (${curS.id}) vs B (${altShoe.id}) — edite B abaixo à vontade.`);
    } else {
      const altTop = suggestAlternativeForSlot(
        pieces,
        { t: curT, layer: curL, b: curB, s: curS },
        "T"
      );
      if (altTop) setSelT(altTop.id);
      onNotify("Modo A/B ativo: Opção A fixa, edite a Opção B nos carrosséis.");
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function cycleSlotInB(slot: "T" | "L" | "B" | "S") {
    if (!recA) return;
    if (slot === "L" && selL) {
      // Allow toggling off 2nd layer cleanly when comparing with vs without layer
      if (recA.layer) {
        setSelL(null);
        return;
      }
    }
    const curBId = slot === "S" ? selS : slot === "T" ? selT : slot === "B" ? selB : selL;
    const next = suggestAlternativeForSlot(
      pieces,
      { t: recA.t, layer: recA.layer, b: recA.b, s: recA.s },
      slot,
      curBId
    );
    if (!next) {
      if (slot === "L") setSelL(null);
      else onNotify("Sem outra alternativa válida para este slot.");
      return;
    }
    if (slot === "T") setSelT(next.id);
    else if (slot === "L") setSelL(next.id);
    else if (slot === "B") setSelB(next.id);
    else if (slot === "S") setSelS(next.id);
  }

  function swapAB() {
    if (!compareA) return;
    const curBState: SavedFavoriteLook = { T: selT, L: selL, B: selB, S: selS };
    setSelT(compareA.T);
    setSelL(compareA.L);
    setSelB(compareA.B);
    setSelS(compareA.S);
    setCompareA(curBState);
  }

  function pickWinner(side: "A" | "B") {
    if (side === "A" && compareA) {
      setSelT(compareA.T);
      setSelL(compareA.L);
      setSelB(compareA.B);
      setSelS(compareA.S);
    }
    setCompareA(null);
    onNotify(`Opção ${side} selecionada!`);
  }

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

  const curRegister = currentRec ? formalityRegisterLabel(outfitFormalityScore(currentRec)) : "";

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
    const isPinnedInA =
      compareA &&
      ((slot === "T" && compareA.T === p.id) ||
        (slot === "L" && compareA.L === p.id) ||
        (slot === "B" && compareA.B === p.id) ||
        (slot === "S" && compareA.S === p.id));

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
          {isPinnedInA && (
            <span className="absolute top-1 left-1 px-1.5 py-0.5 rounded bg-black/75 text-white text-[9px] font-bold">
              A
            </span>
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

  function renderABColumn(
    side: "A" | "B",
    rec: OutfitRec,
    vibeTag: string,
    contexts: string,
    diffSlots: ("T" | "L" | "B" | "S")[]
  ) {
    const items: { slot: "T" | "L" | "B" | "S"; label: string; piece: Piece }[] = [
      { slot: "T", label: "Base", piece: rec.t },
      ...(rec.layer ? [{ slot: "L" as const, label: "Camada", piece: rec.layer }] : []),
      { slot: "B", label: "Baixo", piece: rec.b },
      { slot: "S", label: "Calçado", piece: rec.s },
    ];
    const isB = side === "B";

    return (
      <div
        className={`rounded-2xl border p-3 sm:p-4 flex flex-col gap-2.5 bg-[var(--surface-1)] ${
          isB ? "border-[var(--accent)]/45 ring-1 ring-[var(--accent)]/15" : "border-[var(--line)]"
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-1.5">
          <div className="flex items-center gap-1.5 min-w-0">
            <span
              className={`w-6 h-6 rounded-full text-xs font-bold flex items-center justify-center shrink-0 ${
                isB
                  ? "bg-[var(--accent)] text-[var(--accent-ink)]"
                  : "bg-[var(--ink)] text-[var(--bg)]"
              }`}
            >
              {side}
            </span>
            <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--ink-2)] truncate">
              {isB ? "Testando" : "Fixa"}
            </span>
          </div>
          <span
            className={`px-2 py-0.5 rounded-full text-[11px] font-bold tabular-nums shrink-0 ${
              rec.ev.status === "ok"
                ? "bg-[var(--ok-soft)] text-[var(--ok)]"
                : rec.ev.status === "warn"
                  ? "bg-[var(--warn-soft)] text-[var(--warn)]"
                  : "bg-[var(--bad-soft)] text-[var(--bad)]"
            }`}
          >
            {rec.ev.score}/100
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <span
            className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
              vibeTag.includes("arrumado") || vibeTag.includes("contraste") || vibeTag.includes("Vídeo")
                ? "bg-[var(--accent-soft)] text-[var(--accent)]"
                : "bg-[var(--surface-2)] text-[var(--ink)]"
            }`}
          >
            {vibeTag}
          </span>
          <span className="text-[11px] text-[var(--ink-2)] truncate">{contexts}</span>
        </div>

        {/* Visual Outfit Grid with Diff Highlight */}
        <div className={`grid gap-1.5 ${items.length === 4 ? "grid-cols-2" : "grid-cols-3"}`}>
          {items.map((it) => {
            const isDiff = diffSlots.includes(it.slot);
            return (
              <button
                key={`${side}-${it.slot}`}
                type="button"
                onClick={() => onInspectPiece(it.piece.id)}
                title={`${it.piece.id} · ${it.piece.name}`}
                className={`rounded-xl overflow-hidden text-left transition cursor-pointer ${
                  isDiff
                    ? "ring-2 ring-[var(--accent)] bg-[var(--accent-soft)]/40"
                    : "border border-[var(--line)] bg-[var(--surface-2)]"
                }`}
              >
                <div className="relative aspect-[3/4] studio-mat overflow-hidden">
                  {photoUrls[it.piece.id] ? (
                    <img
                      src={photoUrls[it.piece.id]}
                      alt={it.piece.name}
                      className="w-full h-full object-contain p-1 cutout-img"
                    />
                  ) : (
                    <div
                      className="w-full h-full flex items-center justify-center font-mono text-[10px] font-bold text-white"
                      style={{ backgroundColor: it.piece.hex }}
                    >
                      {it.piece.id}
                    </div>
                  )}
                  {isDiff && (
                    <span className="absolute top-1 left-1 px-1 py-0.5 rounded bg-[var(--accent)] text-[var(--accent-ink)] text-[9px] font-bold uppercase">
                      {it.label}
                    </span>
                  )}
                </div>
                <div className="px-1.5 py-1 bg-[var(--surface-1)]">
                  <p className="font-mono text-[10px] font-bold truncate">{it.piece.id}</p>
                  <p className="text-[10px] text-[var(--ink-2)] truncate hidden sm:block">
                    {it.piece.name}
                  </p>
                </div>
              </button>
            );
          })}
        </div>

        <div className="rounded-xl bg-[var(--surface-2)] px-2.5 py-2 text-[11px] space-y-0.5 text-[var(--ink-2)]">
          <p className="truncate">
            <strong className="text-[var(--ink)]">Cinto:</strong> {rec.ev.belt.label}
          </p>
          <p className="flex items-center justify-between gap-2">
            <span>
              <strong className="text-[var(--ink)]">Vídeo:</strong>{" "}
              {rec.ev.videoSafe ? "OK" : "Atenção"}
            </span>
            <span className="font-mono text-[10px]">{items.map((x) => x.piece.id).join("+")}</span>
          </p>
        </div>

        <div className="flex gap-1.5 mt-auto pt-0.5">
          <button
            type="button"
            onClick={() => pickWinner(side)}
            className={`flex-1 h-8 px-2 rounded-xl text-xs font-semibold cursor-pointer transition ${
              isB
                ? "bg-[var(--accent)] text-[var(--accent-ink)]"
                : "bg-[var(--surface-2)] hover:bg-[var(--surface-3)] text-[var(--ink)]"
            }`}
          >
            Ficar com {side}
          </button>
          <button
            type="button"
            onClick={() => onMarkWorn(rec, `Montador (Opção ${side})`)}
            className="h-8 px-2.5 rounded-xl border border-[var(--line)] bg-[var(--surface-1)] hover:bg-[var(--surface-2)] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
          >
            <Check className="w-3 h-3" />
            <span>Usei</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-serif text-2xl sm:text-3xl font-semibold">Montador 3 Camadas</h2>
          <p className="text-xs sm:text-sm text-[var(--ink-2)]">
            Combine base, sobrecamisa ou tricô, calça e calçado — ou compare duas opções lado a lado em A/B.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => (compareA ? setCompareA(null) : startCompareAB())}
            className={`h-9 px-3.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer border transition ${
              compareA
                ? "bg-[var(--accent)] text-[var(--accent-ink)] border-[var(--accent)]"
                : "bg-[var(--surface-1)] border-[var(--line)] hover:bg-[var(--surface-2)] text-[var(--ink)]"
            }`}
          >
            <Columns2 className="w-4 h-4" />
            <span>{compareA ? "Fechar A/B" : "Comparar A/B"}</span>
          </button>

          <select
            aria-label="Modo de sorteio"
            value={randMode}
            onChange={(e) => setRandMode(e.target.value)}
            className="h-9 px-3 rounded-xl bg-[var(--surface-1)] border border-[var(--line)] text-xs font-semibold"
          >
            <option value="dia">Sortear: Dia a dia</option>
            <option value="consultorio">Sortear: Consultório</option>
            <option value="uti">Sortear: Plantão / Hospital</option>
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

      {/* Visual Side-by-Side A/B Comparator Stage */}
      {compareA && recA && currentRec && abComparison && (
        <section
          aria-label="Comparador visual A/B"
          className="studio-card p-3.5 sm:p-5 space-y-3.5 border-[var(--accent)]/30"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--accent)] inline-flex items-center gap-1.5">
                <Columns2 className="w-3.5 h-3.5" />
                <span>Comparador A/B</span>
              </span>
              {abComparison.diffLabels.length > 0 && (
                <span className="px-2.5 py-0.5 rounded-full bg-[var(--surface-2)] text-[11px] font-mono font-semibold text-[var(--ink)]">
                  {abComparison.diffLabels.join(" · ")}
                </span>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  if (mirrorAbToTv) {
                    setMirrorAbToTv(false);
                    onClearTvCast();
                  } else {
                    setMirrorAbToTv(true);
                    onCastABToTv(compareA, { T: selT, L: selL, B: selB, S: selS }, false);
                  }
                }}
                title={mirrorAbToTv ? "Parar espelhamento na TV" : "Espelhar A/B ao vivo na TV Samsung"}
                aria-label={mirrorAbToTv ? "Parar espelhamento na TV" : "Espelhar comparador A/B na TV Samsung"}
                className={`h-8 px-2.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition ${
                  mirrorAbToTv
                    ? "bg-[var(--accent)] text-[var(--accent-ink)]"
                    : "bg-[var(--surface-2)] hover:bg-[var(--surface-3)] text-[var(--ink)]"
                }`}
              >
                <Tv className="w-3.5 h-3.5" />
                <span>{mirrorAbToTv ? "Ao vivo na TV" : "Ver na TV"}</span>
              </button>
              <button
                type="button"
                onClick={swapAB}
                title="Inverter opções A e B"
                aria-label="Inverter opções A e B"
                className="h-8 px-2.5 rounded-lg bg-[var(--surface-2)] hover:bg-[var(--surface-3)] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
              >
                <ArrowLeftRight className="w-3.5 h-3.5" />
                <span>A ↔ B</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  if (mirrorAbToTv) {
                    setMirrorAbToTv(false);
                    onClearTvCast();
                  }
                  setCompareA(null);
                }}
                aria-label="Fechar comparador A/B"
                className="w-8 h-8 rounded-lg hover:bg-[var(--surface-2)] flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* 1-Tap Quick Alternative Cycle for Option B */}
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--ink-3)] mr-1">
              Testar outro na Opção B:
            </span>
            {(
              [
                ["S", "Calçado"],
                ["T", "Base"],
                ["L", "2ª Camada"],
                ["B", "Baixo"],
              ] as ["T" | "L" | "B" | "S", string][]
            ).map(([slot, label]) => (
              <button
                key={slot}
                type="button"
                onClick={() => cycleSlotInB(slot)}
                className="h-7 px-2.5 rounded-full bg-[var(--surface-2)] hover:bg-[var(--surface-3)] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
              >
                <RefreshCw className="w-3 h-3 text-[var(--accent)]" />
                <span>{label}</span>
              </button>
            ))}
          </div>

          {/* Side-by-Side A vs B Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {renderABColumn("A", recA, abComparison.vibeTagA, abComparison.contextsA, abComparison.diffSlots)}
            {renderABColumn("B", currentRec, abComparison.vibeTagB, abComparison.contextsB, abComparison.diffSlots)}
          </div>

          {/* Editorial Comparison Verdict */}
          <div className="rounded-xl bg-[var(--surface-2)] px-3.5 py-2.5 text-xs sm:text-[13px] text-[var(--ink)] leading-relaxed">
            <strong className="text-[var(--accent)]">Leitura A vs B:</strong> {abComparison.takeaway}
          </div>
        </section>
      )}

      {/* Breathable 2-Row Mobile Sticky Summary Strip (only when NOT in full A/B comparator) */}
      {!compareA && (
        <div className="lg:hidden sticky top-[68px] z-30 studio-card px-3 py-2.5 space-y-2 shadow-[var(--shadow-float)]">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              {verdictTiles.map((vt) => (
                <button
                  key={vt.piece.id}
                  type="button"
                  onClick={() => onInspectPiece(vt.piece.id)}
                  aria-label={`Inspecionar ${vt.piece.id}`}
                  className="w-8 h-10 rounded-lg overflow-hidden studio-mat shrink-0 border border-[var(--line)] cursor-pointer"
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
              <div className="pl-1 min-w-0">
                <span
                  className={`inline-block px-2 py-0.5 rounded-full text-[11px] font-bold tabular-nums ${
                    ev.status === "ok"
                      ? "bg-[var(--ok-soft)] text-[var(--ok)]"
                      : ev.status === "warn"
                        ? "bg-[var(--warn-soft)] text-[var(--warn)]"
                        : "bg-[var(--bad-soft)] text-[var(--bad)]"
                  }`}
                >
                  {ev.score}/100
                </span>
                <p className="text-[11px] font-semibold text-[var(--ink)] truncate mt-0.5">
                  {ev.headline}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={startCompareAB}
                aria-label="Comparar A/B"
                className="h-8 px-2.5 rounded-lg bg-[var(--surface-2)] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
              >
                <Columns2 className="w-3.5 h-3.5 text-[var(--accent)]" />
                <span>A/B</span>
              </button>
              {currentRec && (
                <button
                  type="button"
                  onClick={() => onMarkWorn(currentRec, "Montador")}
                  className="h-8 px-3 rounded-lg bg-[var(--accent)] text-[var(--accent-ink)] text-xs font-semibold cursor-pointer"
                >
                  Usei
                </button>
              )}
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-[var(--line)] text-[11px] text-[var(--ink-2)]">
            <span className="font-mono font-semibold text-[var(--ink)] truncate">
              {verdictTiles.map((x) => x.piece.id).join(" + ")}
            </span>
            <span className="shrink-0">
              {curRegister} · {ev.videoSafe ? "OK p/ Vídeo" : "Atenção Vídeo"}
            </span>
          </div>
        </div>
      )}

      {compareA && (
        <p className="text-xs font-semibold text-[var(--accent)] px-1">
          Editando a Opção B abaixo — toque em qualquer peça dos carrosséis para comparar contra a Opção A fixa.
        </p>
      )}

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
                  aria-label="Rolar Base para a esquerda"
                  className="w-7 h-7 rounded-lg bg-[var(--surface-2)] flex items-center justify-center ml-1 cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => scrollRow(rowTRef, 1)}
                  aria-label="Rolar Base para a direita"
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
                  aria-label="Rolar 2ª Camada para a esquerda"
                  className="w-7 h-7 rounded-lg bg-[var(--surface-2)] flex items-center justify-center cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => scrollRow(rowLRef, 1)}
                  aria-label="Rolar 2ª Camada para a direita"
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
                  aria-label="Rolar Parte de baixo para a esquerda"
                  className="w-7 h-7 rounded-lg bg-[var(--surface-2)] flex items-center justify-center ml-1 cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => scrollRow(rowBRef, 1)}
                  aria-label="Rolar Parte de baixo para a direita"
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
                  aria-label="Rolar Calçado para a esquerda"
                  className="w-7 h-7 rounded-lg bg-[var(--surface-2)] flex items-center justify-center cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => scrollRow(rowSRef, 1)}
                  aria-label="Rolar Calçado para a direita"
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

          <div className="flex flex-wrap items-center justify-between gap-2">
            <span
              className={`px-2.5 py-1 rounded-full text-xs font-bold tabular-nums ${
                ev.status === "ok"
                  ? "bg-[var(--ok-soft)] text-[var(--ok)]"
                  : ev.status === "warn"
                    ? "bg-[var(--warn-soft)] text-[var(--warn)]"
                    : "bg-[var(--bad-soft)] text-[var(--bad)]"
              }`}
            >
              Nota {ev.score}/100 · {curRegister}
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
                  onClick={() => (compareA ? setCompareA(null) : startCompareAB())}
                  className="h-9 px-3 rounded-xl bg-[var(--surface-2)] hover:bg-[var(--surface-3)] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Columns2 className="w-3.5 h-3.5 text-[var(--accent)]" />
                  <span>{compareA ? "Fechar A/B" : "A/B"}</span>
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
                  className="h-9 px-3 rounded-xl bg-[var(--surface-2)] hover:bg-[var(--surface-3)] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <ImageIcon className="w-3.5 h-3.5" />
                  <span>Card</span>
                </button>
                <button
                  type="button"
                  onClick={() => onCastLookToTv(currentRec, "MONTADOR · PROJETADO DO CELULAR")}
                  title="Mostrar na TV Samsung"
                  aria-label="Mostrar look na TV Samsung"
                  className="h-9 px-3 rounded-xl bg-[var(--surface-2)] hover:bg-[var(--surface-3)] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer text-[var(--accent)]"
                >
                  <Tv className="w-3.5 h-3.5" />
                  <span>TV</span>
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
                    aria-label={`Remover favorito ${[f.T, f.L, f.B, f.S].filter(Boolean).join(" + ")}`}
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
