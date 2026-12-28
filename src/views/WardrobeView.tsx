import { useMemo, useState } from "react";
import {
  Camera,
  Check,
  CheckSquare,
  Image as ImageIcon,
  Layers,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Sparkles,
  Square,
  Star,
  Trash2,
  Tv,
  Upload,
} from "lucide-react";
import {
  countPairingsFor,
  generateOutfitTitle,
  isBaseTop,
  isBottom,
  isLayer,
  isMoirePiece,
  isShoe,
  isTop,
  matchesSearchQuery,
  recommendBelt,
} from "../lib/engine";
import { LookFlatLay } from "../components/LookFlatLay";
import { PieceTile } from "../components/PieceTile";
import type { SaveLookDraft } from "../components/SaveLookModal";
import type { Decision, Look, OutfitRec, Piece, SavedFavoriteLook } from "../lib/types";

interface WardrobeViewProps {
  pieces: Piece[];
  looks: Look[];
  photoUrls: Record<string, string>;
  onInspectPiece: (id: string) => void;
  onStartBuilderWithPiece?: (id: string) => void;
  onBatchUpdateDecision: (ids: string[], decisao: Decision) => Promise<void>;
  onOpenNewPiece: () => void;
  onOpenRapidReview: () => void;
  onOpenSaveLook: (draft: SaveLookDraft) => void;
  onDeleteLook: (id: number) => Promise<void>;
  onMarkWorn: (rec: OutfitRec, ctxLabel: string) => void;
  onLoadInBuilder: (fav: SavedFavoriteLook) => void;
  onOpenCard: (rec: OutfitRec, subtitle: string, kicker: string) => void;
  onBatchUploadPhotos: (files: File[]) => Promise<void>;
  onCastLookbookToTv: (look: Look, title: string, layerId: string | null) => void;
}

export function WardrobeView({
  pieces,
  looks,
  photoUrls,
  onInspectPiece,
  onStartBuilderWithPiece,
  onBatchUpdateDecision,
  onOpenRapidReview,
  onOpenSaveLook,
  onDeleteLook,
  onMarkWorn,
  onLoadInBuilder,
  onOpenCard,
  onBatchUploadPhotos,
  onCastLookbookToTv,
}: WardrobeViewProps) {
  const [subtab, setSubtab] = useState<"gal" | "lb">("gal");
  const [query, setQuery] = useState("");
  const [cat, setCat] = useState("Todas");
  const [fam, setFam] = useState("Todas");
  const [statusFilter, setStatusFilter] = useState("active");
  const [sortBy, setSortBy] = useState<"wardrobe" | "id" | "combos" | "least_used" | "review" | "form">("wardrobe");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [lbCtx, setLbCtx] = useState("Todos");
  const [confirmDeleteLookId, setConfirmDeleteLookId] = useState<number | null>(null);
  const [uploadingBatch, setUploadingBatch] = useState(false);

  const byId = useMemo(() => Object.fromEntries(pieces.map((p) => [p.id, p])), [pieces]);
  const activeCount = useMemo(() => pieces.filter((p) => p.decisao !== "Doar").length, [pieces]);
  const donateCount = pieces.length - activeCount;
  const pendingCount = pieces.filter((p) => p.decisao === "Revisar" || p.decisao === "Doar").length;
  const missingPhotos = useMemo(
    () => pieces.filter((p) => !p.photo_path && p.decisao !== "Doar"),
    [pieces]
  );

  const cats = [
    "Todas",
    "Camisa",
    "Camiseta",
    "Calça",
    "Bermuda",
    "Camadas",
    "Calçado",
    "Torcida",
    "Acessório",
  ];
  const fams = useMemo(
    () => ["Todas", ...Array.from(new Set(pieces.map((p) => p.fam).filter(Boolean)))],
    [pieces]
  );

  const filtered = useMemo(() => {
    const res = pieces.filter((p) => {
      if (cat !== "Todas") {
        if (cat === "Camisa" && !/^Camisa/.test(p.cat)) return false;
        else if (cat === "Camadas" && p.cat !== "Moletom/Tricô" && p.cat !== "3ª Camada") return false;
        else if (cat !== "Camisa" && cat !== "Camadas" && p.cat !== cat) return false;
      }
      if (fam !== "Todas" && p.fam !== fam) return false;
      if (statusFilter === "active") {
        if (p.decisao === "Doar") return false;
      } else if (statusFilter === "video") {
        if (
          p.decisao === "Doar" ||
          !isTop(p) ||
          isMoirePiece(p) ||
          /estampa|listrado|xadrez/.test(p.pat) ||
          p.fam === "torcida"
        )
          return false;
      } else if (statusFilter !== "all" && p.decisao !== statusFilter) {
        return false;
      }
      if (query.trim()) {
        const hay = `${p.id} ${p.name} ${p.cat} ${p.subcat} ${p.color} ${p.fam} ${p.obs} ${p.personal_note}`;
        if (!matchesSearchQuery(hay, query)) return false;
      }
      return true;
    });

    res.sort((a, b) => {
      if (sortBy === "wardrobe") {
        const catRank = (p: Piece) => {
          if (/^Camisa/.test(p.cat)) return 0;
          if (p.cat === "Camiseta") return 1;
          if (p.cat === "3ª Camada" || p.cat === "Moletom/Tricô") return 2;
          if (p.cat === "Calça") return 3;
          if (p.cat === "Bermuda") return 4;
          if (p.cat === "Calçado") return 5;
          if (p.cat === "Acessório") return 6;
          return 7;
        };
        const photoDiff = Number(!a.photo_path) - Number(!b.photo_path);
        if (photoDiff !== 0) return photoDiff;
        const catDiff = catRank(a) - catRank(b);
        if (catDiff !== 0) return catDiff;
        return a.id.localeCompare(b.id);
      }
      if (sortBy === "combos") return (countPairingsFor(pieces, b) || 0) - (countPairingsFor(pieces, a) || 0);
      if (sortBy === "least_used") return a.wear_count - b.wear_count;
      if (sortBy === "review") {
        const rank = (d: string) => (d === "Doar" ? 0 : d === "Revisar" ? 1 : 2);
        return rank(a.decisao) - rank(b.decisao);
      }
      if (sortBy === "form") return b.form - a.form;
      return a.id.localeCompare(b.id);
    });
    return res;
  }, [pieces, query, cat, fam, statusFilter, sortBy]);

  const lbContexts = useMemo(
    () => ["Todos", ...Array.from(new Set(looks.map((l) => l.contexto)))],
    [looks]
  );

  const activeAdvancedCount =
    (fam !== "Todas" ? 1 : 0) +
    (statusFilter !== "active" ? 1 : 0) +
    (sortBy !== "wardrobe" ? 1 : 0);

  const hasActiveFilters =
    Boolean(query.trim()) || cat !== "Todas" || fam !== "Todas" || statusFilter !== "active";

  function clearFilters() {
    setQuery("");
    setCat("Todas");
    setFam("Todas");
    setStatusFilter("active");
    setSortBy("wardrobe");
  }

  function toggleSelect(id: string) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }

  return (
    <div className="space-y-3.5">
      {/* Compact Header Row: Segmented Gallery / Lookbook + Secondary Actions */}
      <div className="flex items-center justify-between gap-2">
        <div className="inline-flex bg-[var(--surface-2)] p-1 rounded-xl gap-1">
          <button
            type="button"
            onClick={() => setSubtab("gal")}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer tabular-nums transition ${
              subtab === "gal"
                ? "bg-[var(--surface-1)] text-[var(--ink)] shadow-xs"
                : "text-[var(--ink-2)]"
            }`}
          >
            Peças ({activeCount})
          </button>
          <button
            type="button"
            onClick={() => setSubtab("lb")}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer tabular-nums transition ${
              subtab === "lb"
                ? "bg-[var(--surface-1)] text-[var(--ink)] shadow-xs"
                : "text-[var(--ink-2)]"
            }`}
          >
            Lookbook ({looks.length})
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          {subtab === "gal" ? (
            <>
              <button
                type="button"
                onClick={onOpenRapidReview}
                className="h-8 px-2.5 sm:px-3 rounded-xl bg-[var(--surface-1)] border border-[var(--line)] hover:bg-[var(--surface-2)] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5 text-[var(--accent)]" />
                <span className="hidden sm:inline">Triagem ({pendingCount})</span>
                <span className="sm:hidden">{pendingCount}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setSelectMode((v) => !v);
                  setSelectedIds([]);
                }}
                aria-label="Editar em lote"
                className={`h-8 px-2.5 sm:px-3 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer border ${
                  selectMode
                    ? "bg-[var(--accent)] text-[var(--accent-ink)] border-[var(--accent)]"
                    : "bg-[var(--surface-1)] border-[var(--line)] text-[var(--ink-2)]"
                }`}
              >
                {selectMode ? <CheckSquare className="w-3.5 h-3.5" /> : <Square className="w-3.5 h-3.5" />}
                <span className="hidden sm:inline">{selectMode ? "Sair" : "Lote"}</span>
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() =>
                onOpenSaveLook({
                  titulo: "",
                  contexto: "Consultório",
                  cima: "C17",
                  camada: "",
                  baixo: "P04",
                  calcado: "S07",
                  motivo: "",
                })
              }
              className="h-8 px-3 rounded-xl bg-[var(--accent)] text-[var(--accent-ink)] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Novo look</span>
            </button>
          )}
        </div>
      </div>

      {subtab === "gal" ? (
        <>
          {/* Compact Search + Collapsible Advanced Filters */}
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <div className="relative flex-1 min-w-0">
                <Search className="w-4 h-4 text-[var(--ink-3)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Buscar peça, marca, cor ou ID…"
                  className="w-full h-10 pl-9 pr-3 rounded-xl bg-[var(--surface-1)] border border-[var(--line)] text-base sm:text-sm focus:outline-none focus:border-[var(--accent)]"
                />
              </div>

              <button
                type="button"
                onClick={() => setFiltersOpen((v) => !v)}
                className={`relative h-10 px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 cursor-pointer transition ${
                  filtersOpen || activeAdvancedCount > 0
                    ? "bg-[var(--accent-soft)] border-[var(--accent)]/30 text-[var(--accent)]"
                    : "bg-[var(--surface-1)] border-[var(--line)] text-[var(--ink)]"
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>Filtros</span>
                {activeAdvancedCount > 0 && (
                  <span className="min-w-[16px] h-4 px-1 rounded-full bg-[var(--accent)] text-[var(--accent-ink)] text-[10px] font-bold flex items-center justify-center tabular-nums">
                    {activeAdvancedCount}
                  </span>
                )}
              </button>
            </div>

            {/* Clean Single-Row Category Rail */}
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar -mx-3.5 px-3.5 sm:mx-0 sm:px-0 py-0.5">
              {cats.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setCat(c)}
                  className={`flex-none h-8 px-3 rounded-full text-xs font-semibold border cursor-pointer transition ${
                    cat === c
                      ? "bg-[var(--accent)] text-[var(--accent-ink)] border-[var(--accent)]"
                      : "bg-[var(--surface-1)] border-[var(--line)] text-[var(--ink-2)]"
                  }`}
                >
                  {c}
                </button>
              ))}
            </div>

            {/* Collapsible Secondary Filters Drawer */}
            {filtersOpen && (
              <div className="studio-card p-3.5 space-y-3">
                <div className="grid grid-cols-2 gap-2">
                  <select
                    aria-label="Filtrar por status"
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    className="w-full h-9 px-2.5 rounded-xl bg-[var(--surface-2)] border border-[var(--line)] text-xs font-semibold"
                  >
                    <option value="active">Ativas (sem Doar)</option>
                    <option value="all">Todas (incl. {donateCount} Doar)</option>
                    <option value="Manter">Somente Manter</option>
                    <option value="Revisar">Somente Revisar</option>
                    <option value="Doar">Somente Doar ({donateCount})</option>
                    <option value="video">Seguras p/ Vídeo</option>
                  </select>
                  <select
                    aria-label="Ordenar peças"
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
                    className="w-full h-9 px-2.5 rounded-xl bg-[var(--surface-2)] border border-[var(--line)] text-xs font-semibold"
                  >
                    <option value="wardrobe">Ordenar: Por tipo</option>
                    <option value="id">Ordenar: ID</option>
                    <option value="combos">Mais combinações</option>
                    <option value="least_used">Menos usadas</option>
                    <option value="review">Revisar primeiro</option>
                    <option value="form">Maior formalidade</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--ink-3)]">
                    Família de cor
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {fams.map((f) => (
                      <button
                        key={f}
                        type="button"
                        onClick={() => setFam(f)}
                        className={`h-7 px-2.5 rounded-full text-xs font-semibold capitalize cursor-pointer ${
                          fam === f
                            ? "bg-[var(--accent)] text-[var(--accent-ink)]"
                            : "bg-[var(--surface-2)] text-[var(--ink-2)]"
                        }`}
                      >
                        {f}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Compact Batch Photo Import */}
                <div className="pt-2 border-t border-[var(--line)] flex flex-wrap items-center justify-between gap-2">
                  <label className="h-8 px-3 rounded-xl bg-[var(--surface-2)] hover:bg-[var(--surface-3)] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer text-[var(--ink)]">
                    <Upload className="w-3.5 h-3.5 text-[var(--accent)]" />
                    <span>{uploadingBatch ? "Enviando…" : "Subir recortes em lote"}</span>
                    <input
                      type="file"
                      multiple
                      accept="image/webp,image/png,image/jpeg,.webp,.png,.jpg,.jpeg"
                      disabled={uploadingBatch}
                      className="hidden"
                      onChange={async (e) => {
                        const files = Array.from(e.target.files || []);
                        e.target.value = "";
                        if (!files.length) return;
                        setUploadingBatch(true);
                        try {
                          await onBatchUploadPhotos(files);
                        } finally {
                          setUploadingBatch(false);
                        }
                      }}
                    />
                  </label>
                  {missingPhotos.length > 0 && (
                    <div className="flex items-center gap-1.5 text-[11px] text-[var(--warn)]">
                      <Camera className="w-3.5 h-3.5 shrink-0" />
                      <span>Sem foto:</span>
                      {missingPhotos.map((mp) => (
                        <button
                          key={mp.id}
                          type="button"
                          onClick={() => onInspectPiece(mp.id)}
                          className="px-2 py-0.5 rounded-full bg-[var(--warn-soft)] font-mono font-bold cursor-pointer"
                        >
                          {mp.id}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Quiet Count & Reset Line */}
          <div className="flex items-center justify-between gap-2 px-0.5">
            <p className="text-xs text-[var(--ink-2)] tabular-nums">
              {filtered.length} {filtered.length === 1 ? "peça" : "peças"}
              {statusFilter === "active" && donateCount > 0 ? ` · ${donateCount} p/ doar ocultas` : ""}
            </p>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="h-7 px-2.5 rounded-full bg-[var(--surface-2)] text-xs font-semibold text-[var(--accent)] inline-flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Limpar</span>
              </button>
            )}
          </div>

          {filtered.length === 0 ? (
            <div className="studio-card p-8 sm:p-10 text-center space-y-3">
              <p className="font-serif text-lg font-semibold text-[var(--ink)]">
                Nenhuma peça encontrada
              </p>
              <p className="text-xs sm:text-sm text-[var(--ink-2)] max-w-md mx-auto">
                {query.trim()
                  ? `Não encontramos peças para “${query.trim()}” com os filtros atuais.`
                  : "Nenhuma peça corresponde à combinação de filtros selecionada."}
              </p>
              <button
                type="button"
                onClick={clearFilters}
                className="h-9 px-4 rounded-xl bg-[var(--accent)] text-[var(--accent-ink)] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Limpar filtros</span>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-2.5 sm:gap-3">
              {filtered.map((p) => {
                const isCutout = Boolean(p.photo_path && /\.(webp|png)(\?|$)/i.test(p.photo_path));
                const isContain =
                  isCutout || p.fit_mode === "contain" || (p.fit_mode === "auto" && /^[SA]/.test(p.id));
                const isSel = selectedIds.includes(p.id);
                const canBuild =
                  Boolean(onStartBuilderWithPiece) &&
                  !selectMode &&
                  p.decisao !== "Doar" &&
                  (isBaseTop(p) || isBottom(p) || isShoe(p) || isLayer(p));

                return (
                  <div
                    key={p.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => (selectMode ? toggleSelect(p.id) : onInspectPiece(p.id))}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        if (selectMode) toggleSelect(p.id);
                        else onInspectPiece(p.id);
                      }
                    }}
                    className={`group studio-card overflow-hidden text-left transition hover:-translate-y-0.5 cursor-pointer flex flex-col ${
                      isSel ? "ring-2 ring-[var(--accent)]" : ""
                    }`}
                  >
                    <div
                      className={`relative aspect-[3/4] w-full overflow-hidden ${
                        isContain ? "studio-mat" : "bg-[var(--surface-2)]"
                      }`}
                    >
                      {photoUrls[p.id] ? (
                        <img
                          src={photoUrls[p.id]}
                          alt={p.name}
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
                          className="w-full h-full flex items-center justify-center font-mono text-lg font-bold text-white"
                          style={{ backgroundColor: p.hex }}
                        >
                          {p.id}
                        </div>
                      )}

                      {selectMode && (
                        <span
                          className={`absolute top-2 left-2 w-5 h-5 rounded-md flex items-center justify-center text-[10px] font-bold ${
                            isSel
                              ? "bg-[var(--accent)] text-white"
                              : "bg-black/55 text-white border border-white/40"
                          }`}
                        >
                          {isSel ? "✓" : ""}
                        </span>
                      )}

                      {/* Only show exception status badges */}
                      {(p.in_laundry || p.decisao === "Doar" || p.decisao === "Revisar") && (
                        <span
                          className={`absolute top-2 left-2 px-1.5 py-0.5 rounded-md text-[9px] font-bold uppercase tracking-wide ${
                            p.in_laundry || p.decisao === "Doar"
                              ? "bg-[var(--bad)]/90 text-white"
                              : "bg-amber-600/90 text-white"
                          }`}
                        >
                          {p.in_laundry ? "Cesto" : p.decisao}
                        </span>
                      )}

                      {/* Subtle 1-tap "Montar com esta peça" quick trigger */}
                      {canBuild && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onStartBuilderWithPiece?.(p.id);
                          }}
                          title={`Montar look com ${p.id}`}
                          aria-label={`Montar look com ${p.id}`}
                          className="absolute bottom-2 right-2 w-8 h-8 rounded-full bg-[var(--surface-1)]/90 border border-[var(--line)] text-[var(--accent)] hover:bg-[var(--accent)] hover:text-[var(--accent-ink)] flex items-center justify-center backdrop-blur-sm shadow-xs transition cursor-pointer"
                        >
                          <Layers className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>

                    {/* Clean Minimal 2-Line Caption */}
                    <div className="px-2.5 py-2 flex flex-col gap-0.5">
                      <p className="text-xs font-semibold leading-snug truncate text-[var(--ink)]">
                        {p.name}
                      </p>
                      <div className="flex items-center justify-between gap-1 text-[11px] text-[var(--ink-2)]">
                        <span className="inline-flex items-center gap-1 font-mono text-[10px] font-semibold truncate">
                          <span
                            className="w-2 h-2 rounded-full border shrink-0"
                            style={{ backgroundColor: p.hex, borderColor: "var(--swatch-ring)" }}
                          />
                          <span>{p.id}</span>
                          {p.color && <span className="font-sans font-normal truncate">· {p.color}</span>}
                        </span>
                        {p.is_favorite && (
                          <Star className="w-3 h-3 fill-amber-400 text-amber-500 shrink-0" />
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Floating Batch Edit Bar */}
          {selectMode && selectedIds.length > 0 && (
            <div className="fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-40 studio-card px-4 py-2.5 flex items-center gap-2 shadow-[var(--shadow-float)] flex-wrap justify-center">
              <span className="text-xs font-bold tabular-nums mr-1">
                {selectedIds.length} selecionadas:
              </span>
              {(["Manter", "Revisar", "Doar"] as Decision[]).map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={async () => {
                    await onBatchUpdateDecision(selectedIds, d);
                    setSelectedIds([]);
                    setSelectMode(false);
                  }}
                  className="h-8 px-3 rounded-lg bg-[var(--surface-2)] hover:bg-[var(--accent)] hover:text-[var(--accent-ink)] text-xs font-semibold cursor-pointer"
                >
                  {d}
                </button>
              ))}
            </div>
          )}
        </>
      ) : (
        <div className="space-y-3.5">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar -mx-3.5 px-3.5 sm:mx-0 sm:px-0 py-0.5">
            {lbContexts.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setLbCtx(c)}
                className={`flex-none h-8 px-3 rounded-full text-xs font-semibold border cursor-pointer ${
                  lbCtx === c
                    ? "bg-[var(--accent)] text-[var(--accent-ink)] border-[var(--accent)]"
                    : "bg-[var(--surface-1)] border-[var(--line)] text-[var(--ink-2)]"
                }`}
              >
                {c}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {looks
              .filter((l) => lbCtx === "Todos" || l.contexto === lbCtx)
              .map((l, idx) => {
                const t = byId[l.cima];
                const b = byId[l.baixo];
                const s = byId[l.calcado];
                const mLayer = (l.camada || "").match(/\b([MC]\d{2})\b/);
                const ly = mLayer ? byId[mLayer[1]] : null;
                const pcs = [
                  t ? { label: "Cima", piece: t } : null,
                  ly ? { label: "Camada", piece: ly } : null,
                  b ? { label: "Baixo", piece: b } : null,
                  s ? { label: "Calçado", piece: s } : null,
                ].filter(Boolean) as { label: string; piece: Piece }[];

                if (pcs.length === 1 && t) {
                  return (
                    <article
                      key={idx}
                      className="studio-card p-4 flex gap-4 items-center"
                    >
                      <div className="w-28 shrink-0">
                        <PieceTile
                          piece={t}
                          photoUrl={photoUrls[t.id]}
                          slotLabel={l.contexto}
                          onInspect={onInspectPiece}
                        />
                      </div>
                      <div className="space-y-2 min-w-0">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--accent)]">
                          Destaque · {l.contexto}
                        </p>
                        <h3 className="font-serif text-lg font-semibold leading-snug">{t.name}</h3>
                        {l.motivo && <p className="text-xs text-[var(--ink-2)] line-clamp-2">{l.motivo}</p>}
                        <button
                          type="button"
                          onClick={() =>
                            onStartBuilderWithPiece ? onStartBuilderWithPiece(t.id) : onInspectPiece(t.id)
                          }
                          className="h-8 px-3 rounded-lg bg-[var(--accent)] text-[var(--accent-ink)] text-xs font-semibold cursor-pointer"
                        >
                          Montar com esta peça
                        </button>
                      </div>
                    </article>
                  );
                }

                const lookTitle =
                  (l.titulo || "").trim() ||
                  (t && b ? generateOutfitTitle(t, b, ly) : pcs.map((x) => x.piece.id).join(" + "));

                const openEditLook = () =>
                  onOpenSaveLook({
                    id: l.id,
                    titulo: lookTitle,
                    contexto: l.contexto,
                    cima: l.cima,
                    camada: l.camada,
                    baixo: l.baixo,
                    calcado: l.calcado,
                    motivo: l.motivo,
                  });

                return (
                  <article key={l.id ?? idx} className="studio-card p-3 sm:p-4 flex flex-col gap-3">
                    <div className="flex items-start justify-between gap-2 px-0.5">
                      <div className="min-w-0">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--accent)]">
                          {l.contexto}
                        </p>
                        <h3 className="font-serif text-lg font-semibold mt-0.5 leading-snug truncate">
                          {lookTitle}
                        </h3>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={openEditLook}
                          title="Editar look"
                          aria-label="Editar look"
                          className="w-8 h-8 rounded-lg hover:bg-[var(--surface-2)] text-[var(--ink-2)] flex items-center justify-center cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        {typeof l.id === "number" &&
                          (confirmDeleteLookId === l.id ? (
                            <button
                              type="button"
                              onClick={async () => {
                                await onDeleteLook(l.id!);
                                setConfirmDeleteLookId(null);
                              }}
                              className="h-8 px-2.5 rounded-lg bg-[var(--bad)] text-white text-[11px] font-bold cursor-pointer"
                            >
                              Excluir?
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteLookId(l.id!)}
                              title="Remover do Lookbook"
                              aria-label="Remover do Lookbook"
                              className="w-8 h-8 rounded-lg hover:bg-[var(--bad-soft)] text-[var(--ink-3)] hover:text-[var(--bad)] flex items-center justify-center cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          ))}
                      </div>
                    </div>

                    {t && b && s ? (
                      <LookFlatLay
                        t={t}
                        layer={ly}
                        b={b}
                        s={s}
                        photoUrls={photoUrls}
                        onSlotClick={(_slot, piece) => {
                          if (piece) onInspectPiece(piece.id);
                        }}
                      />
                    ) : (
                      <div className="grid grid-cols-3 gap-2">
                        {pcs.map((x) => (
                          <PieceTile
                            key={x.piece.id}
                            piece={x.piece}
                            photoUrl={photoUrls[x.piece.id]}
                            slotLabel={x.label}
                            onInspect={onInspectPiece}
                          />
                        ))}
                      </div>
                    )}

                    {l.motivo && (
                      <p className="text-xs text-[var(--ink-2)] line-clamp-2 px-0.5">{l.motivo}</p>
                    )}

                    {t && b && s && (
                      <div className="flex gap-1.5 mt-auto pt-0.5">
                        <button
                          type="button"
                          onClick={() => {
                            const belt = recommendBelt(t, b, s, ly);
                            onMarkWorn(
                              {
                                t,
                                layer: ly,
                                b,
                                s,
                                ev: {
                                  ok: true,
                                  status: "ok",
                                  headline: "Lookbook",
                                  score: 90,
                                  issues: [],
                                  warnings: [],
                                  notes: [l.motivo],
                                  belt,
                                  videoSafe: true,
                                  layerTip: l.camada,
                                },
                                tip: l.camada,
                                title: lookTitle,
                              },
                              l.contexto
                            );
                          }}
                          className="flex-1 h-10 rounded-xl bg-[var(--accent)] text-[var(--accent-ink)] text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <Check className="w-4 h-4" />
                          <span>Usar hoje</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onLoadInBuilder({
                              T: t.id,
                              L: ly?.id || null,
                              B: b.id,
                              S: s.id,
                            })
                          }
                          title="Abrir no Montador"
                          aria-label="Abrir look no Montador"
                          className="h-10 px-3 rounded-xl bg-[var(--surface-2)] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Layers className="w-3.5 h-3.5 text-[var(--accent)]" />
                          <span>Montar</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onCastLookbookToTv(l, lookTitle, ly?.id || null)}
                          title="Mostrar look na TV Samsung"
                          aria-label="Mostrar look na TV Samsung"
                          className="w-10 h-10 rounded-xl bg-[var(--surface-2)] hover:bg-[var(--surface-3)] inline-flex items-center justify-center cursor-pointer text-[var(--accent)] shrink-0"
                        >
                          <Tv className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const belt = recommendBelt(t, b, s, ly);
                            onOpenCard(
                              {
                                t,
                                layer: ly,
                                b,
                                s,
                                ev: {
                                  ok: true,
                                  status: "ok",
                                  headline: "Lookbook",
                                  score: 90,
                                  issues: [],
                                  warnings: [],
                                  notes: [l.motivo],
                                  belt,
                                  videoSafe: true,
                                  layerTip: l.camada,
                                },
                                tip: l.camada,
                                title: lookTitle,
                              },
                              l.motivo,
                              `LOOKBOOK / ${l.contexto}`
                            );
                          }}
                          title="Exportar card"
                          aria-label="Exportar card"
                          className="w-10 h-10 rounded-xl bg-[var(--surface-2)] inline-flex items-center justify-center cursor-pointer text-[var(--ink-2)] shrink-0"
                        >
                          <ImageIcon className="w-4 h-4" />
                        </button>
                      </div>
                    )}
                  </article>
                );
              })}
          </div>
        </div>
      )}
    </div>
  );
}
