import { RefreshCw, Star } from "lucide-react";
import type { Piece } from "../lib/types";

interface PieceTileProps {
  piece: Piece;
  photoUrl?: string;
  slotLabel?: string;
  onInspect?: (id: string) => void;
  onQuickSwap?: () => void;
  compact?: boolean;
}

export function PieceTile({
  piece,
  photoUrl,
  slotLabel,
  onInspect,
  onQuickSwap,
  compact = false,
}: PieceTileProps) {
  const isCutout = Boolean(piece.photo_path && /\.(webp|png)(\?|$)/i.test(piece.photo_path));
  const isContain =
    isCutout ||
    piece.fit_mode === "contain" ||
    (piece.fit_mode === "auto" && /^[SA]/.test(piece.id));

  return (
    <div
      role={onInspect ? "button" : undefined}
      tabIndex={onInspect ? 0 : undefined}
      onClick={() => onInspect?.(piece.id)}
      onKeyDown={(e) => {
        if (onInspect && (e.key === "Enter" || e.key === " ")) {
          e.preventDefault();
          onInspect(piece.id);
        }
      }}
      className={`group rounded-2xl overflow-hidden bg-[var(--surface-1)] border border-[var(--line)] transition ${
        onInspect ? "cursor-pointer hover:border-[var(--line-strong)]" : ""
      }`}
    >
      <div
        className={`relative aspect-[3/4] w-full overflow-hidden ${
          isContain ? "studio-mat" : "bg-[var(--surface-2)]"
        }`}
      >
        {photoUrl ? (
          <img
            src={photoUrl}
            alt={piece.name}
            loading="lazy"
            className={`w-full h-full transition-transform duration-200 group-hover:scale-[1.03] ${
              isCutout
                ? "object-contain p-2 cutout-img"
                : isContain
                  ? "object-contain p-2.5"
                  : "object-cover object-[center_22%]"
            }`}
          />
        ) : (
          <div
            className="w-full h-full flex items-center justify-center font-mono text-base font-semibold text-white/90"
            style={{ backgroundColor: piece.hex || "#8d8f92" }}
          >
            {piece.id}
          </div>
        )}

        {slotLabel && (
          <span className="absolute bottom-1.5 left-1.5 px-1.5 py-0.5 rounded-md bg-[var(--surface-1)]/85 border border-[var(--line)] text-[var(--ink)] text-[9px] font-bold uppercase tracking-wider backdrop-blur-sm">
            {slotLabel}
          </span>
        )}

        {piece.in_laundry && (
          <span className="absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded-md bg-[var(--bad)]/90 text-white text-[9px] font-bold">
            Cesto
          </span>
        )}

        {onQuickSwap && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onQuickSwap();
            }}
            title="Trocar esta peça"
            aria-label={`Trocar ${piece.id}`}
            className="absolute top-1.5 right-1.5 w-7 h-7 rounded-full bg-[var(--surface-1)]/85 text-[var(--ink-2)] hover:text-[var(--accent)] flex items-center justify-center border border-[var(--line)] backdrop-blur-sm transition cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {!compact && (
        <div className="px-2 py-1.5 bg-[var(--surface-1)]">
          <div className="flex items-center justify-between gap-1">
            <span className="inline-flex items-center gap-1 font-mono text-[10px] font-semibold text-[var(--ink-2)]">
              <span
                className="w-2 h-2 rounded-full shrink-0 border"
                style={{
                  backgroundColor: piece.hex || "#999",
                  borderColor: "var(--swatch-ring)",
                }}
              />
              {piece.id}
            </span>
            {piece.is_favorite && (
              <Star className="w-3 h-3 fill-amber-400 text-amber-500 shrink-0" />
            )}
          </div>
          <p className="text-[11px] font-medium text-[var(--ink)] truncate mt-0.5">
            {piece.name}
          </p>
        </div>
      )}
    </div>
  );
}
