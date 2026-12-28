import { useEffect, useMemo, useState } from "react";
import {
  ArrowLeftRight,
  BookmarkPlus,
  Check,
  ChevronDown,
  ChevronUp,
  Columns2,
  Dices,
  Image as ImageIcon,
  Layers,
  Lock,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  Tv,
  Video,
  X,
} from "lucide-react";
import { LookFlatLay, type FlatLaySlotKey } from "../components/LookFlatLay";
import type { SaveLookDraft } from "../components/SaveLookModal";
import {
  autoCompleteFromSelection,
  compareOutfitsAB,
  evaluateOutfit,
  formalityRegisterLabel,
  generateOutfitTitle,
  matchesSearchQuery,
  outfitFormalityScore,
  rankComplementsForSelection,
  recommendDaily,
  suggestAlternativeForSlot,
  suggestLooksForSelection,
  type BuilderSelectionLocks,
  type SuggestedDynamicLook,
} from "../lib/engine";
import type { ContextKey, OutfitRec, Piece, SavedFavoriteLook } from "../lib/types";

export interface BuilderInitialRequest {
  locks?: Partial<BuilderSelectionLocks>;
  preset?: SavedFavoriteLook;
  focusSlot?: FlatLaySlotKey;
  nonce: number;
}

interface BuilderViewProps {
  pieces: Piece[];
  photoUrls: Record<string, string>;
  favorites: SavedFavoriteLook[];
  initialRequest: BuilderInitialRequest | null;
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

const EMPTY_LOCKS: BuilderSelectionLocks = { T: null, L: null, B: null, S: null };

const SLOT_META: { key: FlatLaySlotKey; label: string; short: string }[] = [
  { key: "T", label: "Base", short: "Cima" },
  { key: "B", label: "Baixo", short: "Baixo" },
  { key: "S", label: "Calçado", short: "Calçado" },
  { key: "L", label: "2ª Camada", short: "Camada" },
];

function nextOpenSlotAfter(
  locks: BuilderSelectionLocks,
  justPicked: FlatLaySlotKey
): FlatLaySlotKey {
  const order: FlatLaySlotKey[] =
    justPicked === "T"
      ? ["B", "S", "L"]
      : justPicked === "B"
        ? ["T", "S", "L"]
        : justPicked === "L"
          ? ["T", "B", "S"]
          : ["B", "T", "L"];
  for (const s of order) {
    if (s !== "L" && !locks[s]) return s;
  }
  return justPicked;
}

export function BuilderView({
  pieces,
  photoUrls,
  favorites,
  initialRequest,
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
  // User-selected (locked) slots — unlocked slots are dynamically completed by the engine!
  const [locks, setLocks] = useState<BuilderSelectionLocks>(EMPTY_LOCKS);
  // Active suggested completion override (when user taps one of the dynamic suggestion cards)
  const [previewOverride, setPreviewOverride] = useState<SavedFavoriteLook | null>(null);
  const [activeSlot, setActiveSlot] = useState<FlatLaySlotKey>("T");
  const [cleanOnly, setCleanOnly] = useState(true);
  const [showIncompatible, setShowIncompatible] = useState(false);
  const [slotSearch, setSlotSearch] = useState("");
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [randMode, setRandMode] = useState<string>("dia");
  const [showRandMenu, setShowRandMenu] = useState(false);

  // Visual A/B Comparator state
  const [compareA, setCompareA] = useState<SavedFavoriteLook | null>(null);
  const [mirrorAbToTv, setMirrorAbToTv] = useState(false);

  const byId = useMemo(() => Object.fromEntries(pieces.map((p) => [p.id, p])), [pieces]);

  // Apply external entry requests (from Acervo, PieceStudioModal, Hoje, Lookbook, Cesto)
  useEffect(() => {
    if (!initialRequest) return;
    setCompareA(null);
    setSlotSearch("");
    setDetailsOpen(false);
    if (initialRequest.preset) {
      const p = initialRequest.preset;
      setLocks({ T: p.T, L: p.L, B: p.B, S: p.S });
      setPreviewOverride(p);
      setActiveSlot(initialRequest.focusSlot || "S");
    } else if (initialRequest.locks) {
      const nextLocks: BuilderSelectionLocks = {
        T: initialRequest.locks.T ?? null,
        L: initialRequest.locks.L ?? null,
        B: initialRequest.locks.B ?? null,
        S: initialRequest.locks.S ?? null,
      };
      setLocks(nextLocks);
      setPreviewOverride(null);
      if (initialRequest.focusSlot) {
        setActiveSlot(initialRequest.focusSlot);
      } else if (!nextLocks.B) {
        setActiveSlot("B");
      } else if (!nextLocks.T) {
        setActiveSlot("T");
      } else if (!nextLocks.S) {
        setActiveSlot("S");
      } else {
        setActiveSlot("L");
      }
    }
  }, [initialRequest]);

  const lockedCount =
    (locks.T ? 1 : 0) + (locks.L ? 1 : 0) + (locks.B ? 1 : 0) + (locks.S ? 1 : 0);

  // Dynamic auto-completion whenever at least 1 slot is locked (or a preview override exists)
  const autoCompleted = useMemo(() => {
    if (lockedCount === 0) return null;
    return autoCompleteFromSelection(pieces, locks, { cleanOnly, hideReview: true });
  }, [pieces, locks, lockedCount, cleanOnly]);

  // Resolved pieces displayed on the Studio Flat-Lay Canvas
  const resolvedIds = useMemo(() => {
    if (lockedCount === 0 && !previewOverride) {
      return { T: null as string | null, L: null as string | null, B: null as string | null, S: null as string | null };
    }
    const baseT = locks.T || previewOverride?.T || autoCompleted?.t.id || null;
    const baseL = locks.L !== null ? locks.L : previewOverride ? previewOverride.L : autoCompleted?.layer?.id || null;
    const baseB = locks.B || previewOverride?.B || autoCompleted?.b.id || null;
    const baseS = locks.S || previewOverride?.S || autoCompleted?.s.id || null;
    return { T: baseT, L: baseL, B: baseB, S: baseS };
  }, [locks, lockedCount, previewOverride, autoCompleted]);

  const curT = resolvedIds.T ? byId[resolvedIds.T] || null : null;
  const curL = resolvedIds.L ? byId[resolvedIds.L] || null : null;
  const curB = resolvedIds.B ? byId[resolvedIds.B] || null : null;
  const curS = resolvedIds.S ? byId[resolvedIds.S] || null : null;

  const ev = useMemo(() => evaluateOutfit(curT, curB, curS, curL), [curT, curB, curS, curL]);

  const currentRec: OutfitRec | null = useMemo(() => {
    if (!curT || !curB || !curS) return null;
    return {
      t: curT,
      layer: curL,
      b: curB,
      s: curS,
      ev,
      tip: ev.layerTip || ev.notes[0] || "",
      title: generateOutfitTitle(curT, curB, curL),
    };
  }, [curT, curL, curB, curS, ev]);

  // Live-mirror A/B updates onto Samsung TV whenever mirrorAbToTv is toggled on
  useEffect(() => {
    if (!mirrorAbToTv || !compareA || !resolvedIds.T || !resolvedIds.B || !resolvedIds.S) return;
    const timer = window.setTimeout(() => {
      onCastABToTv(
        compareA,
        { T: resolvedIds.T!, L: resolvedIds.L, B: resolvedIds.B!, S: resolvedIds.S! },
        true
      );
    }, 150);
    return () => window.clearTimeout(timer);
  }, [mirrorAbToTv, compareA, resolvedIds, onCastABToTv]);

  // Dynamic complete look suggestions around the user's current locked selection (1-3 pieces locked)
  const dynamicSuggestions: SuggestedDynamicLook[] = useMemo(() => {
    if (lockedCount === 0 || compareA) return [];
    // Even if 3 main slots are locked, still offer layer/alternative suggestions if L isn't locked
    if (locks.T && locks.B && locks.S && locks.L) return [];
    return suggestLooksForSelection(
      pieces,
      locks,
      { cleanOnly, hideReview: true, includeLayerOption: true },
      4
    );
  }, [pieces, locks, lockedCount, cleanOnly, compareA]);

  // Ranked complements for the active slot based on ALL other currently locked pieces
  const rankedComplements = useMemo(() => {
    // In A/B mode, rank against the currently edited Option B pieces
    const effectiveLocks: BuilderSelectionLocks = compareA
      ? {
          T: activeSlot === "T" ? null : resolvedIds.T,
          L: activeSlot === "L" ? null : resolvedIds.L,
          B: activeSlot === "B" ? null : resolvedIds.B,
          S: activeSlot === "S" ? null : resolvedIds.S,
        }
      : locks;
    return rankComplementsForSelection(pieces, effectiveLocks, activeSlot, {
      cleanOnly,
      hideReview: false,
    });
  }, [pieces, locks, activeSlot, cleanOnly, compareA, resolvedIds]);

  const compatibleCount = useMemo(
    () => rankedComplements.filter((x) => x.compatible).length,
    [rankedComplements]
  );

  const visibleComplements = useMemo(() => {
    return rankedComplements.filter((item) => {
      if (!showIncompatible && !item.compatible) return false;
      if (slotSearch.trim()) {
        const p = item.piece;
        const hay = `${p.id} ${p.name} ${p.color} ${p.cat} ${p.subcat} ${p.fam}`;
        if (!matchesSearchQuery(hay, slotSearch)) return false;
      }
      return true;
    });
  }, [rankedComplements, showIncompatible, slotSearch]);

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

  // Pick a piece for the active slot -> locks it, clears conflicting preview, auto-advances to next open slot
  function handlePickPiece(slot: FlatLaySlotKey, piece: Piece, reason: string | null) {
    if (reason) onNotify(`${piece.id}: ${reason}`);

    if (compareA) {
      // Editing Option B directly
      const nextB: SavedFavoriteLook = {
        T: slot === "T" ? piece.id : resolvedIds.T || compareA.T,
        L: slot === "L" ? piece.id : resolvedIds.L,
        B: slot === "B" ? piece.id : resolvedIds.B || compareA.B,
        S: slot === "S" ? piece.id : resolvedIds.S || compareA.S,
      };
      setLocks(nextB);
      setPreviewOverride(nextB);
      return;
    }

    // If tapping the already-locked piece in this slot, toggle unlock cleanly
    if (locks[slot] === piece.id) {
      handleUnlockSlot(slot);
      return;
    }

    const nextLocks: BuilderSelectionLocks = { ...locks, [slot]: piece.id };
    setLocks(nextLocks);
    setPreviewOverride(null);
    setSlotSearch("");

    // Smart auto-advance to the next open main slot so building feels effortless
    const nextSlot = nextOpenSlotAfter(nextLocks, slot);
    if (nextSlot !== slot) {
      setActiveSlot(nextSlot);
    }
  }

  function handleUnlockSlot(slot: FlatLaySlotKey) {
    const nextLocks: BuilderSelectionLocks = { ...locks, [slot]: null };
    setLocks(nextLocks);
    setPreviewOverride(null);
    setActiveSlot(slot);
  }

  function handleClearLayer() {
    setLocks((prev) => ({ ...prev, L: null }));
    if (previewOverride) {
      setPreviewOverride({ ...previewOverride, L: null });
    }
  }

  function handleApplySuggestion(sugg: SuggestedDynamicLook) {
    setPreviewOverride({
      T: sugg.t.id,
      L: sugg.layer?.id || null,
      B: sugg.b.id,
      S: sugg.s.id,
    });
    // If the suggestion includes a 2nd layer, keep user's existing locks intact while previewing all complements
    onNotify(`Prévia aplicada: ${sugg.title}`);
  }

  function handleLockAllCurrent() {
    if (!resolvedIds.T || !resolvedIds.B || !resolvedIds.S) return;
    setLocks({
      T: resolvedIds.T,
      L: resolvedIds.L,
      B: resolvedIds.B,
      S: resolvedIds.S,
    });
    onNotify("Todas as peças fixadas!");
  }

  function handleResetBuilder() {
    setLocks(EMPTY_LOCKS);
    setPreviewOverride(null);
    setCompareA(null);
    setActiveSlot("T");
    setSlotSearch("");
    setDetailsOpen(false);
    if (mirrorAbToTv) {
      setMirrorAbToTv(false);
      onClearTvCast();
    }
  }

  function handleRandomize(modeOverride?: string) {
    const mode = modeOverride || randMode;
    setRandMode(mode);
    setShowRandMenu(false);
    const weather = mode === "frio" ? "frio" : "ameno";
    const ctx = (mode === "frio" ? "dia" : mode) as ContextKey;
    const recs = recommendDaily(
      pieces,
      { ctx, weather, cleanOnly: true, hideReview: true, seedOffset: Math.floor(Math.random() * 200) },
      1
    );
    if (recs[0]) {
      const r = recs[0];
      const next: SavedFavoriteLook = {
        T: r.t.id,
        L: r.layer?.id || null,
        B: r.b.id,
        S: r.s.id,
      };
      setLocks(next);
      setPreviewOverride(next);
      setCompareA(null);
    } else {
      onNotify("Nenhuma combinação encontrada para este modo.");
    }
  }

  function startCompareAB() {
    if (!curT || !curB || !curS) {
      onNotify("Escolha pelo menos uma peça primeiro para comparar A/B.");
      return;
    }
    const pinnedA: SavedFavoriteLook = { T: curT.id, L: curL?.id || null, B: curB.id, S: curS.id };
    setCompareA(pinnedA);
    const altShoe = suggestAlternativeForSlot(pieces, { t: curT, layer: curL, b: curB, s: curS }, "S");
    if (altShoe) {
      const nextB: SavedFavoriteLook = { ...pinnedA, S: altShoe.id };
      setLocks(nextB);
      setPreviewOverride(nextB);
      setActiveSlot("S");
      onNotify(`Comparando A (${curS.id}) vs B (${altShoe.id})`);
    } else {
      const altTop = suggestAlternativeForSlot(pieces, { t: curT, layer: curL, b: curB, s: curS }, "T");
      const nextB: SavedFavoriteLook = { ...pinnedA, T: altTop?.id || pinnedA.T };
      setLocks(nextB);
      setPreviewOverride(nextB);
      setActiveSlot("T");
      onNotify("Modo A/B ativo: edite a Opção B abaixo.");
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function cycleSlotInB(slot: FlatLaySlotKey) {
    if (!recA || !resolvedIds.T || !resolvedIds.B || !resolvedIds.S) return;
    if (slot === "L" && resolvedIds.L && recA.layer) {
      const nextB: SavedFavoriteLook = { T: resolvedIds.T, L: null, B: resolvedIds.B, S: resolvedIds.S };
      setLocks(nextB);
      setPreviewOverride(nextB);
      return;
    }
    const curBId =
      slot === "S" ? resolvedIds.S : slot === "T" ? resolvedIds.T : slot === "B" ? resolvedIds.B : resolvedIds.L;
    const next = suggestAlternativeForSlot(
      pieces,
      { t: recA.t, layer: recA.layer, b: recA.b, s: recA.s },
      slot,
      curBId
    );
    if (!next) {
      if (slot === "L") {
        const nextB: SavedFavoriteLook = { T: resolvedIds.T, L: null, B: resolvedIds.B, S: resolvedIds.S };
        setLocks(nextB);
        setPreviewOverride(nextB);
      } else {
        onNotify("Sem outra alternativa válida para este slot.");
      }
      return;
    }
    const nextB: SavedFavoriteLook = {
      T: slot === "T" ? next.id : resolvedIds.T,
      L: slot === "L" ? next.id : resolvedIds.L,
      B: slot === "B" ? next.id : resolvedIds.B,
      S: slot === "S" ? next.id : resolvedIds.S,
    };
    setLocks(nextB);
    setPreviewOverride(nextB);
  }

  function swapAB() {
    if (!compareA || !resolvedIds.T || !resolvedIds.B || !resolvedIds.S) return;
    const curBState: SavedFavoriteLook = {
      T: resolvedIds.T,
      L: resolvedIds.L,
      B: resolvedIds.B,
      S: resolvedIds.S,
    };
    setLocks(compareA);
    setPreviewOverride(compareA);
    setCompareA(curBState);
  }

  function pickWinner(side: "A" | "B") {
    if (side === "A" && compareA) {
      setLocks(compareA);
      setPreviewOverride(compareA);
    }
    setCompareA(null);
    if (mirrorAbToTv) {
      setMirrorAbToTv(false);
      onClearTvCast();
    }
    onNotify(`Opção ${side} selecionada!`);
  }

  // Contextual dynamic headline explaining what the complement shelf is currently recommending for!
  const otherLockedIds = useMemo(() => {
    const ids: string[] = [];
    if (activeSlot !== "T" && locks.T) ids.push(locks.T);
    if (activeSlot !== "L" && locks.L) ids.push(locks.L);
    if (activeSlot !== "B" && locks.B) ids.push(locks.B);
    if (activeSlot !== "S" && locks.S) ids.push(locks.S);
    return ids;
  }, [locks, activeSlot]);

  const shelfTitle = useMemo(() => {
    if (compareA) {
      const slotName = SLOT_META.find((s) => s.key === activeSlot)?.label || "Peça";
      return `Trocar ${slotName} na Opção B`;
    }
    if (otherLockedIds.length === 0) {
      if (activeSlot === "T") return "Escolha uma camisa ou camiseta para começar";
      if (activeSlot === "B") return "Escolha uma calça ou bermuda para começar";
      if (activeSlot === "S") return "Escolha um calçado para começar";
      return "Escolha uma 2ª ou 3ª camada para começar";
    }
    const forLabel = otherLockedIds.join(" + ");
    if (activeSlot === "T") return `Melhores camisas e camisetas para ${forLabel}`;
    if (activeSlot === "B") return `Melhores calças e bermudas para ${forLabel}`;
    if (activeSlot === "S") return `Melhores calçados para ${forLabel}`;
    return `Camadas que combinam com ${forLabel}`;
  }, [compareA, activeSlot, otherLockedIds]);

  const curRegister = currentRec ? formalityRegisterLabel(outfitFormalityScore(currentRec)) : "";
  const lockedFlags: Partial<Record<FlatLaySlotKey, boolean>> = {
    T: Boolean(locks.T),
    L: Boolean(locks.L),
    B: Boolean(locks.B),
    S: Boolean(locks.S),
  };

  return (
    <div className="space-y-3.5">
      {/* Compact Header Action Strip */}
      <div className="flex items-center justify-between gap-2 relative">
        <div className="flex items-center gap-2 min-w-0">
          <h2 className="font-serif text-xl sm:text-2xl font-semibold leading-tight whitespace-nowrap">
            {compareA ? "Comparar A/B" : "Montador"}
          </h2>
          {!compareA && lockedCount > 0 && (
            <span className="px-2 py-0.5 rounded-full bg-[var(--accent-soft)] text-[var(--accent)] text-[11px] font-semibold tabular-nums whitespace-nowrap">
              {lockedCount === 1 ? "1 fixa" : `${lockedCount} fixas`}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {lockedCount > 0 && !compareA && (
            <button
              type="button"
              onClick={handleResetBuilder}
              title="Limpar e começar do zero"
              aria-label="Limpar seleção"
              className="h-8 px-2.5 rounded-full bg-[var(--surface-1)] border border-[var(--line)] hover:bg-[var(--surface-2)] text-xs font-semibold inline-flex items-center gap-1 text-[var(--ink-2)] cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Limpar</span>
            </button>
          )}

          {currentRec && (
            <button
              type="button"
              onClick={() => (compareA ? setCompareA(null) : startCompareAB())}
              className={`h-8 px-2.5 sm:px-3 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 border cursor-pointer transition ${
                compareA
                  ? "bg-[var(--accent)] text-[var(--accent-ink)] border-[var(--accent)]"
                  : "bg-[var(--surface-1)] border-[var(--line)] hover:bg-[var(--surface-2)] text-[var(--ink)]"
              }`}
            >
              <Columns2 className="w-3.5 h-3.5" />
              <span>{compareA ? "Sair A/B" : "A/B"}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowRandMenu((v) => !v)}
            className="h-8 px-3 rounded-full bg-[var(--accent)] text-[var(--accent-ink)] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer hover:brightness-110 transition"
          >
            <Dices className="w-3.5 h-3.5" />
            <span>Sortear</span>
          </button>
        </div>

        {/* Clean Randomize Context Popover */}
        {showRandMenu && (
          <div className="absolute right-0 top-10 z-30 studio-card p-2 w-52 shadow-[var(--shadow-float)] space-y-1">
            {(
              [
                ["consultorio", "Consultório"],
                ["uti", "Plantão / Hospital"],
                ["dia", "Dia a dia"],
                ["video", "Gravação / Vídeo"],
                ["noite", "Noite"],
                ["frio", "Frio c/ 2ª camada"],
              ] as [string, string][]
            ).map(([k, lbl]) => (
              <button
                key={k}
                type="button"
                onClick={() => handleRandomize(k)}
                className="w-full text-left px-3 py-2 rounded-xl hover:bg-[var(--surface-2)] text-xs font-semibold text-[var(--ink)] cursor-pointer"
              >
                {lbl}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* SIDE-BY-SIDE A/B COMPARATOR (True 2-column even on 390px mobile!) */}
      {compareA && recA && currentRec && abComparison ? (
        <section
          aria-label="Comparador visual A/B"
          className="studio-card p-3 sm:p-4 space-y-2.5 border-[var(--accent)]/30"
        >
          <div className="flex items-center justify-between gap-1.5">
            <div className="flex items-center gap-1 overflow-x-auto no-scrollbar min-w-0">
              {(
                [
                  ["S", "Calçado"],
                  ["T", "Cima"],
                  ["L", "Camada"],
                  ["B", "Baixo"],
                ] as [FlatLaySlotKey, string][]
              ).map(([slot, label]) => (
                <button
                  key={slot}
                  type="button"
                  onClick={() => {
                    setActiveSlot(slot);
                    cycleSlotInB(slot);
                  }}
                  className="flex-none h-7 px-2 rounded-full bg-[var(--surface-2)] hover:bg-[var(--surface-3)] text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                >
                  <RefreshCw className="w-2.5 h-2.5 text-[var(--accent)]" />
                  <span>{label}</span>
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => {
                  if (mirrorAbToTv) {
                    setMirrorAbToTv(false);
                    onClearTvCast();
                  } else if (resolvedIds.T && resolvedIds.B && resolvedIds.S) {
                    setMirrorAbToTv(true);
                    onCastABToTv(
                      compareA,
                      { T: resolvedIds.T, L: resolvedIds.L, B: resolvedIds.B, S: resolvedIds.S },
                      false
                    );
                  }
                }}
                aria-label="Espelhar A/B na TV"
                className={`w-7 h-7 sm:w-auto sm:px-2.5 rounded-full text-[11px] font-semibold inline-flex items-center justify-center gap-1 cursor-pointer ${
                  mirrorAbToTv
                    ? "bg-[var(--accent)] text-[var(--accent-ink)]"
                    : "bg-[var(--surface-2)] text-[var(--ink)]"
                }`}
              >
                <Tv className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{mirrorAbToTv ? "Na TV" : "TV"}</span>
              </button>
              <button
                type="button"
                onClick={swapAB}
                aria-label="Inverter A e B"
                className="w-7 h-7 rounded-full bg-[var(--surface-2)] text-[11px] font-semibold inline-flex items-center justify-center cursor-pointer"
              >
                <ArrowLeftRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* True Side-by-Side 2-Column Stage on Mobile & Desktop */}
          <div className="grid grid-cols-2 gap-2 sm:gap-3">
            {(
              [
                {
                  side: "A" as const,
                  rec: recA,
                  vibe: abComparison.vibeTagA,
                  isB: false,
                },
                {
                  side: "B" as const,
                  rec: currentRec,
                  vibe: abComparison.vibeTagB,
                  isB: true,
                },
              ]
            ).map(({ side, rec, vibe, isB }) => (
              <div
                key={side}
                className={`rounded-2xl border p-2 sm:p-3 flex flex-col gap-2 bg-[var(--surface-1)] ${
                  isB
                    ? "border-[var(--accent)]/50 ring-1 ring-[var(--accent)]/15"
                    : "border-[var(--line)]"
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span
                      className={`w-5 h-5 rounded-full text-[11px] font-bold flex items-center justify-center shrink-0 ${
                        isB
                          ? "bg-[var(--accent)] text-[var(--accent-ink)]"
                          : "bg-[var(--ink)] text-[var(--bg)]"
                      }`}
                    >
                      {side}
                    </span>
                    <span className="text-[11px] font-semibold text-[var(--ink)] truncate">
                      {vibe}
                    </span>
                  </div>
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold tabular-nums shrink-0 ${
                      rec.ev.status === "ok"
                        ? "bg-[var(--ok-soft)] text-[var(--ok)]"
                        : "bg-[var(--warn-soft)] text-[var(--warn)]"
                    }`}
                  >
                    {rec.ev.score}
                  </span>
                </div>

                <LookFlatLay
                  t={rec.t}
                  layer={rec.layer}
                  b={rec.b}
                  s={rec.s}
                  photoUrls={photoUrls}
                  compact
                  diffSlots={abComparison.diffSlots}
                  onSlotClick={(slot, p) => {
                    if (isB) setActiveSlot(slot);
                    else if (p) onInspectPiece(p.id);
                  }}
                />

                <div className="flex gap-1 mt-auto">
                  <button
                    type="button"
                    onClick={() => pickWinner(side)}
                    className={`flex-1 h-8 rounded-xl text-[11px] font-semibold cursor-pointer ${
                      isB
                        ? "bg-[var(--accent)] text-[var(--accent-ink)]"
                        : "bg-[var(--surface-2)] text-[var(--ink)]"
                    }`}
                  >
                    Ficar c/ {side}
                  </button>
                  <button
                    type="button"
                    onClick={() => onMarkWorn(rec, `Montador (Opção ${side})`)}
                    aria-label={`Usar opção ${side}`}
                    className="w-8 h-8 rounded-xl border border-[var(--line)] flex items-center justify-center cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          <p className="rounded-xl bg-[var(--surface-2)] px-3 py-2 text-xs text-[var(--ink)] leading-relaxed">
            <strong className="text-[var(--accent)]">Resumo:</strong> {abComparison.takeaway}
          </p>
        </section>
      ) : (
        /* MAIN STUDIO LOOK STAGE (Top-of-screen visual canvas + 1-line verdict) */
        <div className="grid grid-cols-1 lg:grid-cols-[390px_minmax(0,1fr)] gap-4 items-start">
          {/* LEFT / TOP: Live Interactive Flat-Lay Canvas */}
          <section className="studio-card p-3 sm:p-4 space-y-3 lg:sticky lg:top-[120px]">
            {lockedCount === 0 && !previewOverride ? (
              /* Clean Compact Starter Stage when empty (keeps piece browser right above the fold!) */
              <div className="space-y-2">
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { key: "T" as const, label: "Cima" },
                      { key: "B" as const, label: "Baixo" },
                      { key: "S" as const, label: "Calçado" },
                    ]
                  ).map((st) => (
                    <button
                      key={st.key}
                      type="button"
                      onClick={() => setActiveSlot(st.key)}
                      className={`aspect-[5/4] rounded-2xl border-2 border-dashed flex flex-col items-center justify-center gap-1 p-2 transition cursor-pointer ${
                        activeSlot === st.key
                          ? "border-[var(--accent)] bg-[var(--accent-soft)]/50 text-[var(--accent)]"
                          : "border-[var(--line-strong)] bg-[var(--surface-2)]/40 text-[var(--ink-2)] hover:border-[var(--accent)]/50"
                      }`}
                    >
                      <span
                        className={`w-7 h-7 rounded-full flex items-center justify-center ${
                          activeSlot === st.key
                            ? "bg-[var(--accent)] text-[var(--accent-ink)]"
                            : "bg-[var(--surface-1)] border border-[var(--line)] text-[var(--accent)]"
                        }`}
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </span>
                      <span className="text-[11px] font-semibold text-center leading-tight">
                        {st.label}
                      </span>
                    </button>
                  ))}
                </div>
                <p className="text-center text-[11px] text-[var(--ink-2)]">
                  Toque em qualquer peça abaixo para começar — os complementos se adaptam na hora.
                </p>
              </div>
            ) : (
              /* Live Studio Flat-Lay Canvas */
              <>
                <div className="flex items-center justify-between gap-2 px-0.5">
                  <div className="min-w-0">
                    <h3 className="font-serif text-lg font-semibold leading-snug text-[var(--ink)] truncate">
                      {currentRec ? currentRec.title : "Montando look…"}
                    </h3>
                    <div className="flex items-center gap-1.5 text-[11px] text-[var(--ink-2)]">
                      {currentRec && (
                        <>
                          <span className="font-medium text-[var(--ink)]">{curRegister}</span>
                          <span className="opacity-40">·</span>
                          <span className="inline-flex items-center gap-0.5">
                            <Video className="w-3 h-3" />
                            {ev.videoSafe ? "OK vídeo" : "Atenção vídeo"}
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                  {currentRec && (
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-xs font-bold tabular-nums shrink-0 ${
                        ev.status === "ok"
                          ? "bg-[var(--ok-soft)] text-[var(--ok)]"
                          : ev.status === "warn"
                            ? "bg-[var(--warn-soft)] text-[var(--warn)]"
                            : "bg-[var(--bad-soft)] text-[var(--bad)]"
                      }`}
                    >
                      {ev.score}/100
                    </span>
                  )}
                </div>

                <LookFlatLay
                  t={curT}
                  layer={curL}
                  b={curB}
                  s={curS}
                  photoUrls={photoUrls}
                  lockedSlots={lockedFlags}
                  activeSlot={activeSlot}
                  interactiveSlots
                  onSlotClick={(slot, piece) => {
                    if (activeSlot === slot && piece) {
                      onInspectPiece(piece.id);
                    } else {
                      setActiveSlot(slot);
                    }
                  }}
                  onUnlockSlot={handleUnlockSlot}
                />

                {/* Optional Layer Quick Toggle + Lock-All Hint + Expandable Details */}
                <div className="flex items-center justify-between gap-2 px-0.5">
                  <div className="flex items-center gap-1.5 min-w-0">
                    {!curL ? (
                      <button
                        type="button"
                        onClick={() => setActiveSlot("L")}
                        className="h-7 px-2.5 rounded-full bg-[var(--surface-2)] hover:bg-[var(--surface-3)] text-[11px] font-semibold text-[var(--ink)] inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Plus className="w-3 h-3 text-[var(--accent)]" />
                        <span>2ª camada</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={handleClearLayer}
                        className="h-7 px-2.5 rounded-full bg-[var(--surface-2)] hover:bg-[var(--bad-soft)] hover:text-[var(--bad)] text-[11px] font-semibold text-[var(--ink-2)] inline-flex items-center gap-1 cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                        <span>Tirar {curL.id}</span>
                      </button>
                    )}

                    {lockedCount > 0 && lockedCount < 3 && currentRec && (
                      <button
                        type="button"
                        onClick={handleLockAllCurrent}
                        className="h-7 px-2.5 rounded-full bg-[var(--accent-soft)] text-[var(--accent)] text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Lock className="w-2.5 h-2.5" />
                        <span>Fixar tudo</span>
                      </button>
                    )}
                  </div>

                  {currentRec && (
                    <button
                      type="button"
                      onClick={() => setDetailsOpen((v) => !v)}
                      className="text-[11px] font-semibold text-[var(--accent)] inline-flex items-center gap-0.5 shrink-0 cursor-pointer"
                    >
                      <span>{detailsOpen ? "Ocultar" : "Detalhes"}</span>
                      {detailsOpen ? (
                        <ChevronUp className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5" />
                      )}
                    </button>
                  )}
                </div>

                {/* Expandable Evaluation Details (Belt, Issues, Warnings, Notes) */}
                {currentRec && (detailsOpen || ev.issues.length > 0) && (
                  <div className="rounded-xl bg-[var(--surface-2)] p-3 text-xs space-y-1.5">
                    <p>
                      <strong className="text-[var(--accent)]">Cinto:</strong> {ev.belt.label}
                    </p>
                    {ev.issues.map((m, i) => (
                      <p key={`i-${i}`} className="text-[var(--bad)] font-medium">
                        • {m}
                      </p>
                    ))}
                    {ev.warnings.map((m, i) => (
                      <p key={`w-${i}`} className="text-[var(--warn)] font-medium">
                        • {m}
                      </p>
                    ))}
                    {detailsOpen &&
                      ev.notes.map((m, i) => (
                        <p key={`n-${i}`} className="text-[var(--ink-2)]">
                          • {m}
                        </p>
                      ))}
                  </div>
                )}

                {/* Clean Touch-Friendly Action Row */}
                {currentRec && (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onMarkWorn(currentRec, "Montador")}
                      className="flex-1 h-10 rounded-xl bg-[var(--accent)] text-[var(--accent-ink)] text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:brightness-110 transition cursor-pointer"
                    >
                      <Check className="w-4 h-4" />
                      <span>Usar hoje</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onCastLookToTv(currentRec, "MONTADOR · PROJETADO DO CELULAR")}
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
                          titulo: currentRec.title,
                          contexto: "Dia a dia",
                          cima: currentRec.t.id,
                          camada: currentRec.layer
                            ? `${currentRec.layer.id} (${currentRec.layer.name})`
                            : ev.belt.label,
                          baixo: currentRec.b.id,
                          calcado: currentRec.s.id,
                          motivo: ev.notes[0] || ev.headline,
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
                          currentRec,
                          `${ev.headline} · ${ev.notes[0] || "Combinação personalizada"}`,
                          "GUARDA-ROUPA / MONTADOR"
                        )
                      }
                      title="Exportar card"
                      aria-label="Exportar card"
                      className="w-10 h-10 rounded-xl bg-[var(--surface-2)] hover:bg-[var(--surface-3)] inline-flex items-center justify-center cursor-pointer text-[var(--ink-2)] shrink-0"
                    >
                      <ImageIcon className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </>
            )}
          </section>

          {/* RIGHT / BOTTOM: Dynamic Look Suggestions + Active Slot Complement Picker */}
          <div className="space-y-3.5 min-w-0">
            {/* DYNAMIC COMPLETE-LOOK SUGGESTIONS STRIP (Updates instantly on every selection!) */}
            {dynamicSuggestions.length > 0 && (
              <section className="space-y-2">
                <div className="flex items-center justify-between gap-2 px-0.5">
                  <p className="text-xs font-bold uppercase tracking-wider text-[var(--accent)] inline-flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>
                      Sugestões para {[locks.T, locks.L, locks.B, locks.S].filter(Boolean).join(" + ")}
                    </span>
                  </p>
                  <span className="text-[11px] text-[var(--ink-3)]">Toque p/ testar</span>
                </div>

                <div className="flex gap-2.5 overflow-x-auto snap-x pb-1 -mx-3.5 px-3.5 sm:mx-0 sm:px-0 no-scrollbar">
                  {dynamicSuggestions.map((sugg, idx) => {
                    const isCurrentPreview =
                      resolvedIds.T === sugg.t.id &&
                      (resolvedIds.L || null) === (sugg.layer?.id || null) &&
                      resolvedIds.B === sugg.b.id &&
                      resolvedIds.S === sugg.s.id;

                    // Show the complementary (non-locked) pieces prominently so Erik sees what changes!
                    const compPieces = [
                      !locks.T ? sugg.t : null,
                      sugg.layer && !locks.L ? sugg.layer : null,
                      !locks.B ? sugg.b : null,
                      !locks.S ? sugg.s : null,
                    ].filter(Boolean) as Piece[];
                    const showPieces = compPieces.length > 0 ? compPieces : [sugg.t, sugg.b, sugg.s];

                    const isSinglePiece = showPieces.length === 1;
                    const singleIsShoe = isSinglePiece && /^S/.test(showPieces[0].id);

                    return (
                      <button
                        key={`${sugg.t.id}-${sugg.layer?.id || ""}-${sugg.b.id}-${sugg.s.id}-${idx}`}
                        type="button"
                        onClick={() => handleApplySuggestion(sugg)}
                        className={`flex-none ${
                          isSinglePiece ? "w-[144px] sm:w-[160px]" : "w-[196px] sm:w-[216px]"
                        } snap-start studio-card p-2 text-left space-y-1.5 transition cursor-pointer ${
                          isCurrentPreview
                            ? "ring-2 ring-[var(--accent)] border-[var(--accent)]"
                            : "hover:border-[var(--line-strong)]"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-[11px] font-bold text-[var(--ink)] truncate">
                            {sugg.vibeLabel}
                          </span>
                          <span className="px-1.5 py-0.5 rounded-full bg-[var(--ok-soft)] text-[var(--ok)] text-[10px] font-bold tabular-nums shrink-0">
                            {sugg.ev.score}
                          </span>
                        </div>

                        <div
                          className={`grid gap-1.5 ${
                            showPieces.length === 1
                              ? "grid-cols-1"
                              : showPieces.length === 2
                                ? "grid-cols-2"
                                : "grid-cols-3"
                          }`}
                        >
                          {showPieces.slice(0, 3).map((cp) => (
                            <div
                              key={cp.id}
                              className={`${
                                singleIsShoe ? "aspect-[4/3]" : isSinglePiece ? "aspect-[4/5]" : "aspect-[3/4]"
                              } rounded-xl studio-mat overflow-hidden border border-[var(--line)] relative`}
                            >
                              {photoUrls[cp.id] ? (
                                <img
                                  src={photoUrls[cp.id]}
                                  alt={cp.name}
                                  loading="lazy"
                                  className="absolute inset-0 w-full h-full object-contain p-1.5 cutout-img"
                                />
                              ) : (
                                <div
                                  className="w-full h-full flex items-center justify-center font-mono text-[10px] font-bold text-white"
                                  style={{ backgroundColor: cp.hex }}
                                >
                                  {cp.id}
                                </div>
                              )}
                              <span className="absolute bottom-0.5 left-0.5 px-1 rounded bg-[var(--surface-1)]/85 font-mono text-[9px] font-bold text-[var(--ink)]">
                                {cp.id}
                              </span>
                            </div>
                          ))}
                        </div>

                        <p className="text-[11px] text-[var(--ink-2)] truncate">
                          {showPieces.map((cp) => cp.name.split(",")[0]).join(" · ")}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </section>
            )}

            {/* ACTIVE SLOT COMPLEMENT PICKER (Single focused, large-photo shelf!) */}
            <section className="studio-card p-3 sm:p-4 space-y-3">
              {/* 4-Slot Segmented Selector with Lock Indicators */}
              <div className="grid grid-cols-4 gap-1 bg-[var(--surface-2)] p-1 rounded-xl">
                {SLOT_META.map(({ key, short }) => {
                  const active = activeSlot === key;
                  const lockedId = locks[key];
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => {
                        setActiveSlot(key);
                        setSlotSearch("");
                      }}
                      className={`py-2 px-1.5 rounded-lg text-xs font-semibold flex flex-col items-center justify-center gap-0.5 cursor-pointer transition ${
                        active
                          ? "bg-[var(--surface-1)] text-[var(--ink)] shadow-xs"
                          : "text-[var(--ink-2)] hover:text-[var(--ink)]"
                      }`}
                    >
                      <span className="inline-flex items-center gap-1 leading-none">
                        {lockedId && <Lock className="w-2.5 h-2.5 text-[var(--accent)]" />}
                        <span>{short}</span>
                      </span>
                      <span className="font-mono text-[10px] leading-none text-[var(--ink-3)]">
                        {lockedId || (resolvedIds[key] ? `${resolvedIds[key]}*` : "—")}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Contextual Complement Headline + Compact Controls */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs sm:text-sm font-bold text-[var(--ink)] leading-snug">
                    {shelfTitle}
                  </h3>
                  <span className="text-[11px] font-mono text-[var(--ink-2)] shrink-0 tabular-nums">
                    {compatibleCount} ok
                  </span>
                </div>

                <div className="flex items-center gap-1.5">
                  <div className="relative flex-1 min-w-0">
                    <Search className="w-3.5 h-3.5 text-[var(--ink-3)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="search"
                      value={slotSearch}
                      onChange={(e) => setSlotSearch(e.target.value)}
                      placeholder="Filtrar cor, marca ou ID…"
                      className="w-full h-9 pl-8 pr-2.5 rounded-xl bg-[var(--surface-2)] border border-[var(--line)] text-base sm:text-xs focus:outline-none focus:border-[var(--accent)]"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => setCleanOnly((v) => !v)}
                    className={`h-9 px-2.5 rounded-xl text-[11px] font-semibold shrink-0 cursor-pointer border transition ${
                      cleanOnly
                        ? "bg-[var(--accent-soft)] border-[var(--accent)]/30 text-[var(--accent)]"
                        : "bg-[var(--surface-2)] border-transparent text-[var(--ink-2)]"
                    }`}
                  >
                    Limpas
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowIncompatible((v) => !v)}
                    className={`h-9 px-2.5 rounded-xl text-[11px] font-semibold shrink-0 cursor-pointer border transition ${
                      showIncompatible
                        ? "bg-[var(--accent-soft)] border-[var(--accent)]/30 text-[var(--accent)]"
                        : "bg-[var(--surface-2)] border-transparent text-[var(--ink-2)]"
                    }`}
                  >
                    Todas
                  </button>
                </div>
              </div>

              {/* Clean Large-Photo Complement Grid (3 cols on phone = crisp ~105-115px cutouts; 4 on desktop) */}
              {activeSlot === "L" && (
                <button
                  type="button"
                  onClick={handleClearLayer}
                  className={`w-full h-9 px-3 rounded-xl border text-xs font-semibold flex items-center justify-between cursor-pointer transition ${
                    !resolvedIds.L
                      ? "bg-[var(--accent-soft)] border-[var(--accent)]/40 text-[var(--accent)]"
                      : "bg-[var(--surface-2)] border-transparent text-[var(--ink-2)]"
                  }`}
                >
                  <span>Sem 2ª camada (só base)</span>
                  {!resolvedIds.L && <Check className="w-4 h-4" />}
                </button>
              )}

              {visibleComplements.length === 0 ? (
                <div className="py-8 text-center space-y-2">
                  <p className="text-sm font-semibold text-[var(--ink)]">
                    Nenhuma peça compatível com esse filtro.
                  </p>
                  <div className="flex justify-center gap-2">
                    {cleanOnly && (
                      <button
                        type="button"
                        onClick={() => setCleanOnly(false)}
                        className="h-8 px-3 rounded-xl bg-[var(--surface-2)] text-xs font-semibold text-[var(--accent)] cursor-pointer"
                      >
                        Incluir cesto
                      </button>
                    )}
                    {!showIncompatible && (
                      <button
                        type="button"
                        onClick={() => setShowIncompatible(true)}
                        className="h-8 px-3 rounded-xl bg-[var(--surface-2)] text-xs font-semibold text-[var(--ink)] cursor-pointer"
                      >
                        Ver todas
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 sm:gap-2.5">
                  {visibleComplements.map(({ piece: p, compatible, badge, reason }) => {
                    const isLockedHere = locks[activeSlot] === p.id;
                    const isSuggestedHere = !isLockedHere && resolvedIds[activeSlot] === p.id;
                    const isCutout = Boolean(p.photo_path && /\.(webp|png)(\?|$)/i.test(p.photo_path));
                    const isContain =
                      isCutout || p.fit_mode === "contain" || (p.fit_mode === "auto" && /^[SA]/.test(p.id));
                    const url = photoUrls[p.id];

                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => handlePickPiece(activeSlot, p, reason)}
                        className={`group rounded-2xl overflow-hidden text-left border-2 transition cursor-pointer flex flex-col bg-[var(--surface-1)] ${
                          isLockedHere
                            ? "border-[var(--accent)] ring-2 ring-[var(--accent)]/25"
                            : isSuggestedHere
                              ? "border-dashed border-[var(--accent)]/60"
                              : "border-[var(--line)] hover:border-[var(--line-strong)]"
                        } ${!compatible ? "opacity-45" : ""}`}
                      >
                        <div
                          className={`relative aspect-[3/4] w-full overflow-hidden ${
                            isContain ? "studio-mat" : "bg-[var(--surface-2)]"
                          }`}
                        >
                          {url ? (
                            <img
                              src={url}
                              alt={p.name}
                              loading="lazy"
                              className={`w-full h-full transition-transform duration-200 group-hover:scale-[1.03] ${
                                isCutout
                                  ? "object-contain p-1.5 cutout-img"
                                  : isContain
                                    ? "object-contain p-2"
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

                          {isLockedHere && (
                            <span className="absolute top-1.5 left-1.5 w-5 h-5 rounded-full bg-[var(--accent)] text-[var(--accent-ink)] flex items-center justify-center shadow-xs">
                              <Check className="w-3 h-3" />
                            </span>
                          )}

                          {badge && !isLockedHere && (
                            <span
                              className={`absolute bottom-1 left-1 px-1.5 py-0.5 rounded-md text-[9px] font-bold backdrop-blur-sm ${
                                badge === "Cesto"
                                  ? "bg-[var(--bad)]/90 text-white"
                                  : "bg-[var(--surface-1)]/90 text-[var(--accent)] border border-[var(--line)]"
                              }`}
                            >
                              {badge}
                            </span>
                          )}
                        </div>

                        <div className="px-2 py-1.5 bg-[var(--surface-1)]">
                          <p className="text-[11px] font-semibold text-[var(--ink)] truncate leading-tight">
                            {p.name}
                          </p>
                          <p className="font-mono text-[10px] text-[var(--ink-2)] truncate mt-0.5">
                            {p.id}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Saved Quick Favorites (compact, only if non-empty) */}
            {favorites.length > 0 && (
              <div className="studio-card p-3 space-y-2">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--ink-2)] inline-flex items-center gap-1.5">
                  <Layers className="w-3.5 h-3.5 text-[var(--accent)]" />
                  <span>Favoritos ({favorites.length})</span>
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {favorites.map((f, i) => (
                    <div
                      key={i}
                      className="inline-flex items-center gap-1 pl-2.5 pr-1 py-1 rounded-full bg-[var(--surface-2)] text-xs"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setLocks(f);
                          setPreviewOverride(f);
                        }}
                        className="font-mono font-semibold hover:text-[var(--accent)] cursor-pointer"
                      >
                        {[f.T, f.L, f.B, f.S].filter(Boolean).join("+")}
                      </button>
                      <button
                        type="button"
                        aria-label={`Remover favorito ${i + 1}`}
                        onClick={() => onDeleteFavorite(i)}
                        className="w-5 h-5 rounded-full hover:bg-[var(--bad-soft)] text-[var(--ink-3)] hover:text-[var(--bad)] flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* When in A/B mode, show the active Option B complement picker below the side-by-side stage */}
      {compareA && (
        <section className="studio-card p-3 sm:p-4 space-y-3">
          <div className="grid grid-cols-4 gap-1 bg-[var(--surface-2)] p-1 rounded-xl">
            {SLOT_META.map(({ key, short }) => {
              const active = activeSlot === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setActiveSlot(key)}
                  className={`py-2 px-1.5 rounded-lg text-xs font-semibold cursor-pointer transition ${
                    active
                      ? "bg-[var(--surface-1)] text-[var(--ink)] shadow-xs"
                      : "text-[var(--ink-2)]"
                  }`}
                >
                  {short}
                </button>
              );
            })}
          </div>

          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs sm:text-sm font-bold text-[var(--ink)]">{shelfTitle}</h3>
            <span className="text-[11px] font-mono text-[var(--ink-2)]">{compatibleCount} ok</span>
          </div>

          {activeSlot === "L" && (
            <button
              type="button"
              onClick={handleClearLayer}
              className={`w-full h-9 px-3 rounded-xl border text-xs font-semibold flex items-center justify-between cursor-pointer ${
                !resolvedIds.L
                  ? "bg-[var(--accent-soft)] border-[var(--accent)]/40 text-[var(--accent)]"
                  : "bg-[var(--surface-2)] border-transparent text-[var(--ink-2)]"
              }`}
            >
              <span>Sem 2ª camada na Opção B</span>
              {!resolvedIds.L && <Check className="w-4 h-4" />}
            </button>
          )}

          <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
            {visibleComplements.map(({ piece: p, compatible, badge, reason }) => {
              const isSelectedB = resolvedIds[activeSlot] === p.id;
              const isPinnedA = compareA[activeSlot] === p.id;
              const url = photoUrls[p.id];
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => handlePickPiece(activeSlot, p, reason)}
                  className={`rounded-2xl overflow-hidden text-left border-2 transition cursor-pointer bg-[var(--surface-1)] ${
                    isSelectedB
                      ? "border-[var(--accent)] ring-2 ring-[var(--accent)]/25"
                      : "border-[var(--line)]"
                  } ${!compatible ? "opacity-45" : ""}`}
                >
                  <div className="relative aspect-[3/4] studio-mat overflow-hidden">
                    {url ? (
                      <img
                        src={url}
                        alt={p.name}
                        loading="lazy"
                        className="w-full h-full object-contain p-1.5 cutout-img"
                      />
                    ) : (
                      <div
                        className="w-full h-full flex items-center justify-center font-mono text-xs font-bold text-white"
                        style={{ backgroundColor: p.hex }}
                      >
                        {p.id}
                      </div>
                    )}
                    {isPinnedA && (
                      <span className="absolute top-1 left-1 px-1.5 py-0.5 rounded bg-[var(--ink)] text-[var(--bg)] text-[9px] font-bold">
                        A
                      </span>
                    )}
                    {badge && (
                      <span className="absolute bottom-1 left-1 px-1 py-0.5 rounded bg-[var(--surface-1)]/90 text-[var(--accent)] text-[9px] font-bold">
                        {badge}
                      </span>
                    )}
                  </div>
                  <div className="px-2 py-1">
                    <p className="font-mono text-[10px] font-bold truncate">{p.id}</p>
                    <p className="text-[10px] text-[var(--ink-2)] truncate">{p.name}</p>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
