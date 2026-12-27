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
  isMoirePiece,
  isTop,
  isTopVideoPiece,
  matchesSearchQuery,
  recommendBelt,
} from "../lib/engine";
import { PieceTile } from "../components/PieceTile";
import type { SaveLookDraft } from "../components/SaveLookModal";
import type { Decision, Look, OutfitRec, Piece, SavedFavoriteLook } from "../lib/types";

interface WardrobeViewProps {
  pieces: Piece[];
  looks: Look[];
  photoUrls: Record<string, string>;
  onInspectPiece: (id: string) => void;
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
  onBatchUpdateDecision,
  onOpenNewPiece,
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
  const [statusFilter, setStatusFilter] = useState("all");
  const [sortBy, setSortBy] = useState<"id" | "combos" | "least_used" | "review" | "form">("id");
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [lbCtx, setLbCtx] = useState("Todos");
  const [confirmDeleteLookId, setConfirmDeleteLookId] = useState<number | null>(null);
  const [uploadingBatch, setUploadingBatch] = useState(false);

  const byId = useMemo(() => Object.fromEntries(pieces.map((p) => [p.id, p])), [pieces]);
  const pendingCount = pieces.filter((p) => p.decisao === "Revisar" || p.decisao === "Doar").length;
  const missingPhotos = useMemo(
    () => pieces.filter((p) => !p.photo_path && p.decisao !== "Doar"),
    [pieces]
  );

  const cats = ["Todas", "Camisa", "Camiseta", "Moletom/Tricô", "Calça/Bermuda", "Torcida", "Calçado", "Acessório"];
  const fams = useMemo(
    () => ["Todas", ...Array.from(new Set(pieces.map((p) => p.fam).filter(Boolean)))],
    [pieces]
  );

  const filtered = useMemo(() => {
    const res = pieces.filter((p) => {
      if (cat !== "Todas") {
        if (cat === "Camisa" && !/^Camisa/.test(p.cat)) return false;
        else if (cat === "Calça/Bermuda" && !/Calça|Bermuda/.test(p.cat)) return false;
        else if (cat !== "Camisa" && cat !== "Calça/Bermuda" && p.cat !== cat) return false;
      }
      if (fam !== "Todas" && p.fam !== fam) return false;
      if (statusFilter === "video") {
        if (!isTop(p) || isMoirePiece(p) || /estampa|listrado|xadrez/.test(p.pat) || p.fam === "torcida") return false;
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

  const hasActiveFilters =
    Boolean(query.trim()) || cat !== "Todas" || fam !== "Todas" || statusFilter !== "all";

  function clearFilters() {
    setQuery("");
    setCat("Todas");
    setFam("Todas");
    setStatusFilter("all");
  }

  function toggleSelect(id: string) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-serif text-2xl sm:text-3xl font-semibold">Acervo &amp; Lookbook</h2>
          <p className="text-xs sm:text-sm text-[var(--ink-2)]">
            Toque em qualquer peça para editar classificação, ajustar a foto ou ver com o que ela combina.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onOpenRapidReview}
            className="h-9 px-3.5 rounded-xl bg-[var(--surface-2)] hover:bg-[var(--surface-3)] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5 text-[var(--accent)]" />
            <span>Triagem rápida ({pendingCount})</span>
          </button>
          <button
            type="button"
            onClick={onOpenNewPiece}
            className="h-9 px-3.5 rounded-xl bg-[var(--accent)] text-[var(--accent-ink)] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Nova peça</span>
          </button>
        </div>
      </div>

      {/* Subtabs with dynamic counts */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex bg-[var(--surface-2)] p-1 rounded-xl gap-1">
          <button
            type="button"
            onClick={() => setSubtab("gal")}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer tabular-nums ${
              subtab === "gal"
                ? "bg-[var(--surface-1)] text-[var(--ink)] shadow-xs"
                : "text-[var(--ink-2)]"
            }`}
          >
            Galeria ({pieces.length})
          </button>
          <button
            type="button"
            onClick={() => setSubtab("lb")}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer tabular-nums ${
              subtab === "lb"
                ? "bg-[var(--surface-1)] text-[var(--ink)] shadow-xs"
                : "text-[var(--ink-2)]"
            }`}
          >
            Lookbook ({looks.length})
          </button>
        </div>

        {subtab === "gal" ? (
          <button
            type="button"
            onClick={() => {
              setSelectMode((v) => !v);
              setSelectedIds([]);
            }}
            className={`h-8 px-3 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
              selectMode
                ? "bg-[var(--accent)] text-[var(--accent-ink)]"
                : "bg-[var(--surface-2)] text-[var(--ink-2)]"
            }`}
          >
            {selectMode ? <CheckSquare className="w-3.5 h-3.5" /> : <Square className="w-3.5 h-3.5" />}
            <span>{selectMode ? "Sair da seleção" : "Editar em lote"}</span>
          </button>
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

      {subtab === "gal" ? (
        <>
          {missingPhotos.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 rounded-xl bg-[var(--warn-soft)] border border-[var(--warn)]/20 text-xs">
              <span className="inline-flex items-center gap-2 font-medium text-[var(--warn)]">
                <Camera className="w-4 h-4 shrink-0" />
                <span>
                  {missingPhotos.length} {missingPhotos.length === 1 ? "peça ainda sem foto" : "peças ainda sem foto"} — toque para fotografar direto do celular:
                </span>
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                <label className="h-7 px-2.5 rounded-full bg-[var(--accent)] text-[var(--accent-ink)] font-semibold text-[11px] inline-flex items-center gap-1 cursor-pointer">
                  <Upload className="w-3 h-3" />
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
                {missingPhotos.map((mp) => (
                  <button
                    key={mp.id}
                    type="button"
                    onClick={() => onInspectPiece(mp.id)}
                    className="h-7 px-2.5 rounded-full bg-[var(--surface-1)] text-[var(--ink)] font-mono font-bold text-[11px] hover:ring-1 hover:ring-[var(--accent)] cursor-pointer"
                  >
                    {mp.id} · {mp.name.split(" ").slice(0, 2).join(" ")}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="studio-card p-3.5 space-y-2.5">
            <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-2">
              <div className="relative col-span-2 sm:flex-1 sm:min-w-[220px]">
                <Search className="w-4 h-4 text-[var(--ink-3)] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Buscar por ID (C17), marca (Hering, Levi's), cor…"
                  className="w-full h-9 pl-9 pr-3 rounded-xl bg-[var(--surface-2)] border border-[var(--line)] text-xs sm:text-sm"
                />
              </div>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="w-full sm:w-auto h-9 px-2.5 rounded-xl bg-[var(--surface-2)] border border-[var(--line)] text-xs font-semibold"
              >
                <option value="all">Decisão: Todas</option>
                <option value="Manter">Somente Manter</option>
                <option value="Revisar">Somente Revisar</option>
                <option value="Doar">Somente Doar</option>
                <option value="video">Seguras p/ Vídeo</option>
              </select>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
                className="w-full sm:w-auto h-9 px-2.5 rounded-xl bg-[var(--surface-2)] border border-[var(--line)] text-xs font-semibold"
              >
                <option value="id">Ordenar: ID</option>
                <option value="combos">Mais combinações</option>
                <option value="least_used">Menos usadas</option>
                <option value="review">Revisar primeiro</option>
                <option value="form">Maior formalidade</option>
              </select>
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--ink-3)] shrink-0 mr-1">
                Tipo:
              </span>
              {cats.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setCat(c)}
                  className={`flex-none h-7 px-2.5 rounded-full text-xs font-semibold cursor-pointer ${
                    cat === c
                      ? "bg-[var(--accent)] text-[var(--accent-ink)]"
                      : "bg-[var(--surface-2)] text-[var(--ink-2)]"
                  }`}
                >
                  {c}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--ink-3)] shrink-0 mr-1">
                Cor:
              </span>
              {fams.map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setFam(f)}
                  className={`flex-none h-7 px-2.5 rounded-full text-xs font-semibold capitalize cursor-pointer ${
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

          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-[var(--ink-2)] tabular-nums">
              Mostrando {filtered.length} de {pieces.length} peças
            </p>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="h-7 px-2.5 rounded-full bg-[var(--surface-2)] hover:bg-[var(--surface-3)] text-xs font-semibold text-[var(--accent)] inline-flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Limpar filtros</span>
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
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3">
            {filtered.map((p) => {
              const combos = countPairingsFor(pieces, p);
              const isCutout = Boolean(p.photo_path && /\.(webp|png)(\?|$)/i.test(p.photo_path));
              const isContain = isCutout || p.fit_mode === "contain" || (p.fit_mode === "auto" && /^[SA]/.test(p.id));
              const isSel = selectedIds.includes(p.id);

              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => (selectMode ? toggleSelect(p.id) : onInspectPiece(p.id))}
                  className={`studio-card overflow-hidden text-left transition hover:-translate-y-0.5 cursor-pointer flex flex-col ${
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
                        className={`w-full h-full ${
                          isCutout
                            ? "object-contain p-1.5 cutout-img"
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

                    {p.in_laundry && (
                      <span className="absolute top-2 right-2 px-1.5 py-0.5 rounded-md bg-[var(--bad)] text-white text-[10px] font-bold">
                        Cesto
                      </span>
                    )}
                  </div>

                  <div className="p-2.5 flex-1 flex flex-col gap-1">
                    <div className="flex items-center justify-between gap-1">
                      <span className="inline-flex items-center gap-1.5 font-mono text-xs font-bold">
                        <span
                          className="w-2.5 h-2.5 rounded-full border shrink-0"
                          style={{ backgroundColor: p.hex, borderColor: "var(--swatch-ring)" }}
                        />
                        {p.id}
                        {p.is_favorite && <Star className="w-3 h-3 fill-amber-400 text-amber-500" />}
                      </span>
                      {p.decisao === "Doar" ? (
                        <span className="px-1.5 py-0.5 rounded-full bg-[var(--bad-soft)] text-[var(--bad)] text-[10px] font-bold">
                          Doar
                        </span>
                      ) : p.decisao === "Revisar" ? (
                        <span className="px-1.5 py-0.5 rounded-full bg-[var(--warn-soft)] text-[var(--warn)] text-[10px] font-bold">
                          Revisar
                        </span>
                      ) : isTopVideoPiece(p) ? (
                        <span className="px-1.5 py-0.5 rounded-full bg-[var(--ok-soft)] text-[var(--ok)] text-[10px] font-bold">
                          Vídeo
                        </span>
                      ) : null}
                    </div>
                    <p className="text-xs font-semibold leading-snug line-clamp-2 text-[var(--ink)]">
                      {p.name}
                    </p>
                    <p className="text-[11px] text-[var(--ink-2)] mt-auto tabular-nums">
                      {combos !== null ? `${combos} combinações` : p.subcat || p.cat}
                      {p.wear_count > 0 ? ` · ${p.wear_count}x` : ""}
                    </p>
                  </div>
                </button>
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
        <div className="space-y-4">
          <div className="flex flex-wrap gap-1.5">
            {lbContexts.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setLbCtx(c)}
                className={`h-8 px-3 rounded-full text-xs font-semibold cursor-pointer ${
                  lbCtx === c
                    ? "bg-[var(--accent)] text-[var(--accent-ink)]"
                    : "bg-[var(--surface-2)] text-[var(--ink-2)]"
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

                // Single-piece editorial spotlight layout (fixes broken 1-of-3 grid!)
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
                      <div className="space-y-2">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--accent)]">
                          Destaque · {l.contexto}
                        </p>
                        <h3 className="font-serif text-lg font-semibold">{t.name}</h3>
                        {l.camada && (
                          <p className="text-xs px-2.5 py-1.5 rounded-lg bg-[var(--surface-2)]">
                            {l.camada}
                          </p>
                        )}
                        <p className="text-xs text-[var(--ink-2)]">{l.motivo}</p>
                        <button
                          type="button"
                          onClick={() => onInspectPiece(t.id)}
                          className="h-8 px-3 rounded-lg bg-[var(--accent)] text-[var(--accent-ink)] text-xs font-semibold cursor-pointer"
                        >
                          Ver combinações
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
                  <article key={l.id ?? idx} className="studio-card p-4 flex flex-col gap-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--accent)]">
                          Lookbook · {l.contexto}
                        </p>
                        <h3 className="font-serif text-lg font-semibold mt-0.5 leading-snug">
                          {lookTitle}
                        </h3>
                        <p className="font-mono text-[11px] text-[var(--ink-3)] mt-0.5">
                          {pcs.map((x) => x.piece.id).join(" + ")}
                        </p>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={openEditLook}
                          title="Editar look"
                          aria-label="Editar look"
                          className="w-7 h-7 rounded-lg hover:bg-[var(--surface-2)] text-[var(--ink-2)] flex items-center justify-center cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        {typeof l.id === "number" && (
                          confirmDeleteLookId === l.id ? (
                            <button
                              type="button"
                              onClick={async () => {
                                await onDeleteLook(l.id!);
                                setConfirmDeleteLookId(null);
                              }}
                              className="h-7 px-2 rounded-lg bg-[var(--bad)] text-white text-[11px] font-bold cursor-pointer"
                            >
                              Excluir?
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteLookId(l.id!)}
                              title="Remover do Lookbook"
                              aria-label="Remover do Lookbook"
                              className="w-7 h-7 rounded-lg hover:bg-[var(--bad-soft)] text-[var(--ink-3)] hover:text-[var(--bad)] flex items-center justify-center cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )
                        )}
                      </div>
                    </div>

                    <div className={`grid gap-2 ${pcs.length === 4 ? "grid-cols-2 sm:grid-cols-4 md:grid-cols-2" : "grid-cols-3"}`}>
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

                    {l.camada && (
                      <div className="rounded-xl bg-[var(--surface-2)] px-3 py-2 text-xs">
                        <strong>Detalhe:</strong> {l.camada}
                      </div>
                    )}
                    {l.motivo && <p className="text-xs text-[var(--ink-2)]">{l.motivo}</p>}

                    {t && b && s && (
                      <div className="flex gap-2 mt-auto pt-1">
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
                          className="flex-1 h-9 rounded-xl bg-[var(--accent)] text-[var(--accent-ink)] text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" />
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
                          className="h-9 px-3 rounded-xl bg-[var(--surface-2)] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Layers className="w-3.5 h-3.5" />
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
                          className="h-9 px-3 rounded-xl bg-[var(--surface-2)] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <ImageIcon className="w-3.5 h-3.5" />
                          <span>Card</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onCastLookbookToTv(l, lookTitle, ly?.id || null)}
                          title="Mostrar look na TV Samsung"
                          aria-label="Mostrar look na TV Samsung"
                          className="h-9 px-2.5 rounded-xl bg-[var(--surface-2)] hover:bg-[var(--surface-3)] text-xs font-semibold inline-flex items-center justify-center cursor-pointer text-[var(--accent)]"
                        >
                          <Tv className="w-3.5 h-3.5" />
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
