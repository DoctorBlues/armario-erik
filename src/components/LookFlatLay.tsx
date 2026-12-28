import { Lock, Plus, RefreshCw, X } from "lucide-react";
import type { Piece } from "../lib/types";

export type FlatLaySlotKey = "T" | "L" | "B" | "S";

export interface FlatLaySlot {
  slot: FlatLaySlotKey;
  label: string;
  piece: Piece | null;
  locked?: boolean;
  suggested?: boolean;
  active?: boolean;
}

interface LookFlatLayProps {
  t: Piece | null;
  layer?: Piece | null;
  b: Piece | null;
  s: Piece | null;
  photoUrls: Record<string, string>;
  /** Highlight which slots are user-locked vs engine-suggested (used in Dynamic Builder) */
  lockedSlots?: Partial<Record<FlatLaySlotKey, boolean>>;
  /** Currently focused slot in Dynamic Builder */
  activeSlot?: FlatLaySlotKey | null;
  /** Optional single anchor ID highlighted (used in TodayView) */
  anchorId?: string | null;
  /** Compact variant for A/B side-by-side comparison */
  compact?: boolean;
  /** Diff slots highlighted in A/B comparison */
  diffSlots?: FlatLaySlotKey[];
  /** Show empty slot placeholders (for Dynamic Builder) */
  interactiveSlots?: boolean;
  onSlotClick?: (slot: FlatLaySlotKey, piece: Piece | null) => void;
  onUnlockSlot?: (slot: FlatLaySlotKey) => void;
  onQuickSwap?: (slot: FlatLaySlotKey) => void;
}

function renderGarmentImage(piece: Piece, photoUrl?: string, padClass = "p-2") {
  const isCutout = Boolean(piece.photo_path && /\.(webp|png)(\?|$)/i.test(piece.photo_path));
  const isContain =
    isCutout || piece.fit_mode === "contain" || (piece.fit_mode === "auto" && /^[SA]/.test(piece.id));

  if (!photoUrl) {
    return (
      <div
        className="w-full h-full flex flex-col items-center justify-center gap-0.5 text-white/95"
        style={{ backgroundColor: piece.hex || "#8d8f92" }}
      >
        <span className="font-mono text-sm font-bold">{piece.id}</span>
        <span className="text-[10px] opacity-85 px-2 text-center line-clamp-1">{piece.color}</span>
      </div>
    );
  }

  return (
    <img
      src={photoUrl}
      alt={piece.name}
      loading="lazy"
      className={`w-full h-full transition-transform duration-200 group-hover:scale-[1.03] ${
        isCutout
          ? `object-contain ${padClass} cutout-img`
          : isContain
            ? `object-contain ${padClass}`
            : "object-cover object-[center_22%]"
      }`}
    />
  );
}

export function LookFlatLay({
  t,
  layer = null,
  b,
  s,
  photoUrls,
  lockedSlots,
  activeSlot = null,
  anchorId = null,
  compact = false,
  diffSlots,
  interactiveSlots = false,
  onSlotClick,
  onUnlockSlot,
  onQuickSwap,
}: LookFlatLayProps) {
  const hasLayer = Boolean(layer || (interactiveSlots && activeSlot === "L"));

  function renderCell(
    slot: FlatLaySlotKey,
    label: string,
    piece: Piece | null,
    heightClass: string
  ) {
    const isLocked = Boolean(lockedSlots?.[slot] || (piece && anchorId && piece.id === anchorId));
    const isSuggested = Boolean(interactiveSlots && piece && !lockedSlots?.[slot]);
    const isActive = activeSlot === slot;
    const isDiff = Boolean(diffSlots?.includes(slot));

    const borderStyle = isActive
      ? "ring-2 ring-[var(--accent)] border-[var(--accent)] bg-[var(--surface-1)]"
      : isDiff
        ? "ring-2 ring-[var(--accent)] border-[var(--accent)]/60"
        : isLocked && interactiveSlots
          ? "border-[var(--accent)]/55 ring-1 ring-[var(--accent)]/20"
          : isSuggested
            ? "border-dashed border-[var(--line-strong)]"
            : "border-[var(--line)]";

    return (
      <div
        key={slot}
        role={onSlotClick ? "button" : undefined}
        tabIndex={onSlotClick ? 0 : undefined}
        onClick={() => onSlotClick?.(slot, piece)}
        onKeyDown={(e) => {
          if (onSlotClick && (e.key === "Enter" || e.key === " ")) {
            e.preventDefault();
            onSlotClick(slot, piece);
          }
        }}
        aria-label={piece ? `${label}: ${piece.id} ${piece.name}` : `Escolher ${label}`}
        className={`group relative rounded-2xl overflow-hidden border studio-mat transition ${borderStyle} ${heightClass} ${
          onSlotClick ? "cursor-pointer" : ""
        }`}
      >
        {piece ? (
          <div className="absolute inset-0">
            {renderGarmentImage(
              piece,
              photoUrls[piece.id],
              compact ? "p-1.5" : slot === "S" ? "p-2 sm:p-2.5" : "p-2 sm:p-3"
            )}
          </div>
        ) : (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 text-[var(--ink-3)] p-2">
            <span className="w-8 h-8 rounded-full bg-[var(--surface-1)] border border-[var(--line)] flex items-center justify-center">
              <Plus className="w-4 h-4 text-[var(--accent)]" />
            </span>
            <span className="text-[11px] font-semibold text-[var(--ink-2)]">{label}</span>
          </div>
        )}

        {/* Whisper-light corner ID / state label — never blocks garment center */}
        {piece && (
          <div className="absolute bottom-1.5 left-1.5 right-1.5 flex items-center justify-between gap-1 pointer-events-none">
            <span
              className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md backdrop-blur-md text-[10px] font-mono font-semibold tracking-tight max-w-full truncate ${
                isDiff || (isLocked && interactiveSlots)
                  ? "bg-[var(--accent)]/90 text-[var(--accent-ink)]"
                  : "bg-[var(--surface-1)]/85 text-[var(--ink)] border border-[var(--line)]"
              }`}
            >
              {isLocked && interactiveSlots && <Lock className="w-2.5 h-2.5 shrink-0" />}
              <span>{piece.id}</span>
              {!compact && anchorId && piece.id === anchorId && (
                <span className="font-sans font-bold text-[9px] uppercase">· Fixa</span>
              )}
              {!compact && isSuggested && (
                <span className="font-sans font-medium text-[9px] text-[var(--ink-2)]">· sug.</span>
              )}
            </span>

            {piece.in_laundry && (
              <span className="px-1.5 py-0.5 rounded-md bg-[var(--bad)]/90 text-white text-[9px] font-bold shrink-0">
                Cesto
              </span>
            )}
          </div>
        )}

        {/* Top-right clean micro-action: Unlock (builder) OR Quick Swap (today) */}
        {piece && isLocked && interactiveSlots && onUnlockSlot && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onUnlockSlot(slot);
            }}
            title={`Soltar ${label}`}
            aria-label={`Soltar ${piece.id}`}
            className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-[var(--surface-1)]/90 border border-[var(--line)] text-[var(--ink-2)] hover:text-[var(--bad)] flex items-center justify-center backdrop-blur-sm transition cursor-pointer"
          >
            <X className="w-3 h-3" />
          </button>
        )}

        {piece && onQuickSwap && !(anchorId && piece.id === anchorId) && !interactiveSlots && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onQuickSwap(slot);
            }}
            title={`Trocar ${label}`}
            aria-label={`Trocar ${piece.id}`}
            className="absolute top-1.5 right-1.5 w-7 h-7 rounded-full bg-[var(--surface-1)]/85 border border-[var(--line)] text-[var(--ink-2)] hover:text-[var(--accent)] hover:border-[var(--accent)] flex items-center justify-center backdrop-blur-sm transition cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
    );
  }

  // 4-piece layout (with 2ª Camada): clean balanced 2x2 studio grid
  if (hasLayer) {
    const h = compact ? "aspect-[3/4]" : "aspect-[4/5]";
    return (
      <div className={`grid grid-cols-2 ${compact ? "gap-1.5" : "gap-2"}`}>
        {renderCell("T", "Base", t, h)}
        {renderCell("L", "Camada", layer, h)}
        {renderCell("B", "Baixo", b, h)}
        {renderCell("S", "Calçado", s, compact ? "aspect-[4/3]" : "aspect-[4/5]")}
      </div>
    );
  }

  // 3-piece editorial flat-lay layout: Hero Top on left (58%) + Bottom & Footwear stacked on right (42%)
  return (
    <div
      className={`grid grid-cols-12 ${compact ? "gap-1.5 h-[206px] sm:h-[236px]" : "gap-2 h-[268px] sm:h-[296px]"}`}
    >
      <div className="col-span-7 h-full min-h-0 overflow-hidden">
        {renderCell("T", "Base", t, "h-full w-full min-h-0")}
      </div>
      <div className={`col-span-5 h-full min-h-0 flex flex-col ${compact ? "gap-1.5" : "gap-2"}`}>
        <div className="flex-[1.35] min-h-0 overflow-hidden">
          {renderCell("B", "Baixo", b, "h-full w-full min-h-0")}
        </div>
        <div className="flex-[0.95] min-h-0 overflow-hidden">
          {renderCell("S", "Calçado", s, "h-full w-full min-h-0")}
        </div>
      </div>
    </div>
  );
}
