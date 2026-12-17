import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, Check, Edit3, SkipForward, Trash2, X } from "lucide-react";
import type { Decision, Piece } from "../lib/types";

interface RapidReviewModalProps {
  open: boolean;
  pieces: Piece[];
  photoUrls: Record<string, string>;
  onClose: () => void;
  onUpdatePiece: (id: string, patch: Partial<Piece>) => Promise<void>;
  onOpenStudio: (id: string) => void;
}

export function RapidReviewModal({
  open,
  pieces,
  photoUrls,
  onClose,
  onUpdatePiece,
  onOpenStudio,
}: RapidReviewModalProps) {
  const [scope, setScope] = useState<"pending" | "all">("pending");
  const [idx, setIdx] = useState(0);

  const deck = useMemo(() => {
    if (scope === "pending") {
      const p = pieces.filter((x) => x.decisao === "Revisar" || x.decisao === "Doar");
      return p.length ? p : pieces;
    }
    return pieces;
  }, [pieces, scope]);

  useEffect(() => {
    if (idx >= deck.length) setIdx(0);
  }, [deck.length, idx]);

  const current = deck[idx] || null;

  useEffect(() => {
    if (!open || !current) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
      if (e.key === "1") decide("Manter");
      if (e.key === "2") decide("Revisar");
      if (e.key === "3") decide("Doar");
      if (e.key === "ArrowRight") setIdx((i) => (i + 1) % deck.length);
      if (e.key.toLowerCase() === "e") {
        onClose();
        onOpenStudio(current.id);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, current?.id, deck.length]);

  if (!open || !current) return null;

  async function decide(decisao: Decision) {
    if (!current) return;
    await onUpdatePiece(current.id, { decisao });
    if (deck.length > 1) {
      setIdx((i) => (i + 1) % deck.length);
    }
  }

  const isCutout = Boolean(current.photo_path && /\.(webp|png)(\?|$)/i.test(current.photo_path));
  const isContain =
    isCutout ||
    current.fit_mode === "contain" ||
    (current.fit_mode === "auto" && /^[SA]/.test(current.id));

  return (
    <div
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[2px] flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="studio-card w-full max-w-md p-5 space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-[var(--accent)]">
              Triagem Rápida
            </span>
            <span className="font-mono text-xs text-[var(--ink-2)] tabular-nums">
              {idx + 1}/{deck.length}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setScope((s) => (s === "pending" ? "all" : "pending"));
                setIdx(0);
              }}
              className="px-2.5 py-1 rounded-full bg-[var(--surface-2)] text-xs font-semibold cursor-pointer"
            >
              {scope === "pending" ? "Pendentes" : "Todas"}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-full hover:bg-[var(--surface-2)] flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Large Garment Photo */}
        <div
          className={`relative aspect-[3/4] max-h-[44vh] mx-auto rounded-2xl overflow-hidden border border-[var(--line)] ${
            isContain ? "studio-mat" : "bg-[var(--surface-2)]"
          }`}
        >
          {photoUrls[current.id] ? (
            <img
              src={photoUrls[current.id]}
              alt={current.name}
              className={`w-full h-full ${
                isCutout
                  ? "object-contain p-3 cutout-img"
                  : isContain
                    ? "object-contain p-4"
                    : "object-cover object-[center_22%]"
              }`}
            />
          ) : (
            <div
              className="w-full h-full flex items-center justify-center font-mono text-xl font-bold text-white"
              style={{ backgroundColor: current.hex }}
            >
              {current.id}
            </div>
          )}
          <span className="absolute top-2.5 left-2.5 font-mono text-xs font-bold px-2 py-0.5 rounded-md bg-black/70 text-white">
            {current.id}
          </span>
          <span className="absolute top-2.5 right-2.5 text-xs font-bold px-2 py-0.5 rounded-md bg-black/70 text-white">
            {current.decisao}
          </span>
        </div>

        <div>
          <h3 className="font-serif text-lg font-semibold leading-snug">{current.name}</h3>
          <p className="text-xs text-[var(--ink-2)] mt-0.5">
            {current.cat} · {current.color} · Formalidade {current.form}/5 · {current.est}
            {current.obs ? ` · Obs: ${current.obs}` : ""}
          </p>
        </div>

        {/* Quick Formality Row */}
        <div className="grid grid-cols-5 bg-[var(--surface-2)] p-1 rounded-xl gap-1">
          {[1, 2, 3, 4, 5].map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => onUpdatePiece(current.id, { form: f })}
              className={`py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                current.form === f
                  ? "bg-[var(--accent)] text-[var(--accent-ink)]"
                  : "text-[var(--ink-2)]"
              }`}
            >
              f={f}
            </button>
          ))}
        </div>

        {/* 1-Tap Decision Buttons */}
        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={() => decide("Manter")}
            className="h-11 rounded-xl bg-[var(--ok-soft)] text-[var(--ok)] font-semibold text-xs flex items-center justify-center gap-1.5 hover:brightness-95 cursor-pointer"
          >
            <Check className="w-4 h-4" />
            <span>Manter</span>
          </button>
          <button
            type="button"
            onClick={() => decide("Revisar")}
            className="h-11 rounded-xl bg-[var(--warn-soft)] text-[var(--warn)] font-semibold text-xs flex items-center justify-center gap-1.5 hover:brightness-95 cursor-pointer"
          >
            <AlertTriangle className="w-4 h-4" />
            <span>Revisar</span>
          </button>
          <button
            type="button"
            onClick={() => decide("Doar")}
            className="h-11 rounded-xl bg-[var(--bad-soft)] text-[var(--bad)] font-semibold text-xs flex items-center justify-center gap-1.5 hover:brightness-95 cursor-pointer"
          >
            <Trash2 className="w-4 h-4" />
            <span>Doar</span>
          </button>
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenStudio(current.id);
            }}
            className="flex-1 h-9 rounded-xl bg-[var(--surface-2)] text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Edit3 className="w-3.5 h-3.5" />
            <span>Editar completo / Foto</span>
          </button>
          <button
            type="button"
            onClick={() => setIdx((i) => (i + 1) % deck.length)}
            className="h-9 px-4 rounded-xl bg-[var(--surface-2)] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
          >
            <span>Pular</span>
            <SkipForward className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
