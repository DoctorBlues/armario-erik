import { useMemo, useState } from "react";
import { Pin, Search, X } from "lucide-react";
import { isBaseTop, isBottom, isLayer, isShoe, matchesSearchQuery } from "../lib/engine";
import type { Piece } from "../lib/types";

interface AnchorPickerModalProps {
  open: boolean;
  pieces: Piece[];
  photoUrls: Record<string, string>;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onClose: () => void;
}

type GroupKey = "all" | "top" | "layer" | "bottom" | "shoe";

export function AnchorPickerModal({
  open,
  pieces,
  photoUrls,
  selectedId,
  onSelect,
  onClose,
}: AnchorPickerModalProps) {
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState<GroupKey>("all");

  const list = useMemo(() => {
    return pieces
      .filter((p) => {
        if (p.decisao === "Doar" || p.cat === "Acessório") return false;
        if (group === "top" && !isBaseTop(p)) return false;
        if (group === "layer" && !isLayer(p)) return false;
        if (group === "bottom" && !isBottom(p)) return false;
        if (group === "shoe" && !isShoe(p)) return false;
        if (query.trim()) {
          const hay = `${p.id} ${p.name} ${p.color} ${p.cat} ${p.subcat} ${p.fam}`;
          if (!matchesSearchQuery(hay, query)) return false;
        }
        return true;
      })
      .sort((a, b) => Number(a.in_laundry) - Number(b.in_laundry) || a.id.localeCompare(b.id));
  }, [pieces, query, group]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex items-end sm:items-center justify-center sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="studio-card w-full max-w-2xl max-h-[88dvh] flex flex-col rounded-t-3xl sm:rounded-2xl overflow-hidden pb-[max(12px,env(safe-area-inset-bottom))]"
      >
        <div className="p-4 sm:p-5 border-b border-[var(--line)] space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--accent)] inline-flex items-center gap-1">
                <Pin className="w-3.5 h-3.5" />
                <span>Montar em volta de uma peça</span>
              </p>
              <h2 className="font-serif text-xl font-semibold">Qual peça você quer usar hoje?</h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-full hover:bg-[var(--surface-2)] flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex flex-wrap gap-2 items-center">
            <div className="relative flex-1 min-w-[180px]">
              <Search className="w-4 h-4 text-[var(--ink-3)] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Buscar por ID (C44, P04, S07), cor ou nome…"
                className="w-full h-10 pl-9 pr-3 rounded-xl bg-[var(--surface-2)] border border-[var(--line)] text-base sm:text-sm focus:outline-none focus:border-[var(--accent)]"
              />
            </div>
            {selectedId && (
              <button
                type="button"
                onClick={() => {
                  onSelect(null);
                  onClose();
                }}
                className="h-9 px-3 rounded-xl bg-[var(--bad-soft)] text-[var(--bad)] text-xs font-semibold cursor-pointer"
              >
                Soltar peça ({selectedId})
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {(
              [
                ["all", "Todas"],
                ["top", "Cima / Base"],
                ["layer", "2ª Camada"],
                ["bottom", "Calça / Bermuda"],
                ["shoe", "Calçado"],
              ] as [GroupKey, string][]
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setGroup(k)}
                className={`flex-none h-7 px-3 rounded-full text-xs font-semibold cursor-pointer ${
                  group === k
                    ? "bg-[var(--accent)] text-[var(--accent-ink)]"
                    : "bg-[var(--surface-2)] text-[var(--ink-2)]"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="p-4 overflow-y-auto grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-2.5">
          {list.length === 0 && (
            <div className="col-span-full py-8 text-center space-y-2">
              <p className="text-sm font-semibold text-[var(--ink)]">Nenhuma peça encontrada.</p>
              <button
                type="button"
                onClick={() => {
                  setQuery("");
                  setGroup("all");
                }}
                className="h-8 px-3 rounded-xl bg-[var(--surface-2)] text-xs font-semibold text-[var(--accent)] cursor-pointer"
              >
                Limpar filtros
              </button>
            </div>
          )}
          {list.map((p) => {
            const active = p.id === selectedId;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  onSelect(p.id);
                  onClose();
                }}
                className={`rounded-xl overflow-hidden text-left border-2 transition cursor-pointer bg-[var(--surface-2)] ${
                  active
                    ? "border-[var(--accent)] ring-2 ring-[var(--accent)]/30"
                    : "border-transparent hover:border-[var(--line-strong)]"
                } ${p.in_laundry ? "opacity-65" : ""}`}
              >
                <div className="relative aspect-[3/4] studio-mat overflow-hidden">
                  {photoUrls[p.id] ? (
                    <img
                      src={photoUrls[p.id]}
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
                  {p.in_laundry && (
                    <span className="absolute top-1 right-1 px-1 py-0.5 rounded bg-[var(--bad)] text-white text-[9px] font-bold">
                      Cesto
                    </span>
                  )}
                </div>
                <div className="px-2 py-1.5 bg-[var(--surface-1)]">
                  <p className="font-mono text-[10px] font-bold text-[var(--ink)] truncate">{p.id}</p>
                  <p className="text-[11px] text-[var(--ink-2)] truncate">{p.name}</p>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
