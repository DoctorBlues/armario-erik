import { useMemo, useState } from "react";
import { AlertCircle, Check, Layers, Plus, RotateCcw, Search, Sparkles, Trash2 } from "lucide-react";
import { PieceTile } from "../components/PieceTile";
import { isBaseTop, isBottom, isTop, matchesSearchQuery, maxWearsBeforeWash } from "../lib/engine";
import type { Piece, SavedFavoriteLook, WearEntry } from "../lib/types";

interface LaundryViewProps {
  pieces: Piece[];
  photoUrls: Record<string, string>;
  history: WearEntry[];
  wearSinceWash: Record<string, number>;
  onToggleLaundry: (id: string, inLaundry: boolean) => void;
  onResetWearSinceWash: (id: string) => void;
  onWashAll: () => void;
  onDeleteHistoryEntry: (id: string) => void;
  onClearHistory: () => void;
  onLoadInBuilder: (fav: SavedFavoriteLook) => void;
  onInspectPiece: (id: string) => void;
}

export function LaundryView({
  pieces,
  photoUrls,
  history,
  wearSinceWash,
  onToggleLaundry,
  onResetWearSinceWash,
  onWashAll,
  onDeleteHistoryEntry,
  onClearHistory,
  onLoadInBuilder,
  onInspectPiece,
}: LaundryViewProps) {
  const [pickerQuery, setPickerQuery] = useState("");
  const byId = useMemo(() => Object.fromEntries(pieces.map((p) => [p.id, p])), [pieces]);

  const clothes = pieces.filter((p) => (isTop(p) || isBottom(p)) && p.decisao !== "Doar");
  const dirty = clothes.filter((p) => p.in_laundry);
  const clean = clothes.filter((p) => !p.in_laundry);
  const wornUnique = clothes.filter((p) => p.wear_count > 0).length;
  const mostWorn = [...clothes].sort((a, b) => b.wear_count - a.wear_count)[0];

  const reusableInUse = useMemo(() => {
    return clean
      .map((p) => {
        const max = maxWearsBeforeWash(p);
        const cur = wearSinceWash[p.id] || 0;
        return { piece: p, cur, max: max || 1 };
      })
      .filter((x) => x.max > 1 && x.cur > 0)
      .sort((a, b) => b.cur / b.max - a.cur / a.max);
  }, [clean, wearSinceWash]);

  const dueForWashCount = reusableInUse.filter((x) => x.cur >= x.max).length;

  const quickPickerList = useMemo(() => {
    return clean
      .filter((p) => matchesSearchQuery(`${p.id} ${p.name} ${p.color} ${p.cat} ${p.subcat}`, pickerQuery))
      .slice(0, 10);
  }, [clean, pickerQuery]);

  const unworn = useMemo(
    () =>
      pieces
        .filter(
          (p) =>
            (isBaseTop(p) || isBottom(p)) &&
            p.decisao === "Manter" &&
            p.form >= 2 &&
            p.fam !== "torcida" &&
            !/estampa grande/.test(p.pat || "") &&
            p.wear_count === 0 &&
            !p.in_laundry
        )
        .slice(0, 12),
    [pieces]
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-serif text-2xl sm:text-3xl font-semibold">Cesto &amp; Uso</h2>
          <p className="text-xs sm:text-sm text-[var(--ink-2)]">
            Peças no cesto saem das recomendações diárias até você lavar. Acompanhe o giro real do armário.
          </p>
        </div>
        <button
          type="button"
          onClick={onWashAll}
          disabled={dirty.length === 0}
          className="h-9 px-4 rounded-xl bg-[var(--accent)] text-[var(--accent-ink)] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-45"
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span>Lavar tudo ({dirty.length})</span>
        </button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="studio-card p-4">
          <p className="font-serif text-3xl font-semibold tabular-nums">{dirty.length}</p>
          <p className="text-xs text-[var(--ink-2)] mt-1">No cesto de lavar</p>
        </div>
        <div className="studio-card p-4">
          <p className="font-serif text-3xl font-semibold tabular-nums">{history.length}</p>
          <p className="text-xs text-[var(--ink-2)] mt-1">Looks registrados</p>
        </div>
        <div className="studio-card p-4">
          <p className="font-serif text-3xl font-semibold tabular-nums">
            {wornUnique}/{clothes.length}
          </p>
          <p className="text-xs text-[var(--ink-2)] mt-1">Peças já usadas no giro</p>
        </div>
        <div className="studio-card p-4">
          <div className="flex items-baseline gap-2">
            <p className="font-serif text-3xl font-semibold font-mono">
              {mostWorn && mostWorn.wear_count > 0 ? mostWorn.id : "–"}
            </p>
            {mostWorn && mostWorn.wear_count > 0 && (
              <span className="text-xs font-semibold text-[var(--accent)] tabular-nums">
                {mostWorn.wear_count}x
              </span>
            )}
          </div>
          <p className="text-xs text-[var(--ink-2)] mt-1 truncate">
            {mostWorn && mostWorn.wear_count > 0 ? mostWorn.name : "Peça mais usada"}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Basket + Thumbnail Quick-Picker */}
        <div className="studio-card p-4 space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-[var(--ink-2)]">
              Cesto de roupa suja
            </span>
            <span className="text-xs font-mono text-[var(--ink-2)] tabular-nums">
              {dirty.length} {dirty.length === 1 ? "peça" : "peças"}
            </span>
          </div>

          {dirty.length === 0 ? (
            <div className="p-6 text-center rounded-xl bg-[var(--surface-2)] text-xs text-[var(--ink-2)]">
              Cesto vazio! Todas as suas peças estão limpas e disponíveis.
            </div>
          ) : (
            <div className="space-y-2">
              {dirty.map((p) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between gap-2 p-2 rounded-xl bg-[var(--surface-2)]"
                >
                  <button
                    type="button"
                    onClick={() => onInspectPiece(p.id)}
                    className="flex items-center gap-2.5 text-left cursor-pointer"
                  >
                    {photoUrls[p.id] && (
                      <img
                        src={photoUrls[p.id]}
                        alt={p.id}
                        className="w-9 h-11 object-contain p-0.5 studio-mat rounded-lg shrink-0"
                      />
                    )}
                    <div>
                      <p className="font-mono text-xs font-bold">{p.id}</p>
                      <p className="text-xs text-[var(--ink-2)] truncate max-w-[200px]">
                        {p.name}
                      </p>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggleLaundry(p.id, false)}
                    className="h-8 px-3 rounded-lg bg-[var(--surface-1)] border border-[var(--line)] text-xs font-semibold inline-flex items-center gap-1 shrink-0 cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5 text-[var(--ok)]" />
                    <span>Lavada</span>
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Visual Thumbnail Quick-Picker */}
          <div className="pt-3 border-t border-[var(--line)] space-y-2.5">
            <p className="text-xs font-bold uppercase tracking-wider text-[var(--ink-2)]">
              Mandar peça para o cesto
            </p>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[var(--ink-3)] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={pickerQuery}
                onChange={(e) => setPickerQuery(e.target.value)}
                placeholder="Buscar por ID, cor ou peça…"
                className="w-full h-9 pl-8 pr-3 rounded-xl bg-[var(--surface-2)] border border-[var(--line)] text-xs"
              />
            </div>
            <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
              {quickPickerList.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => onToggleLaundry(p.id, true)}
                  className="flex-none w-20 rounded-xl overflow-hidden bg-[var(--surface-2)] hover:ring-2 hover:ring-[var(--accent)] text-left transition cursor-pointer relative"
                >
                  <div className="aspect-[3/4] w-full overflow-hidden studio-mat">
                    {photoUrls[p.id] ? (
                      <img
                        src={photoUrls[p.id]}
                        alt={p.id}
                        className="w-full h-full object-contain p-1 cutout-img"
                      />
                    ) : (
                      <div className="w-full h-full" style={{ backgroundColor: p.hex }} />
                    )}
                    <span className="absolute top-1 right-1 w-5 h-5 rounded-full bg-black/70 text-white flex items-center justify-center">
                      <Plus className="w-3 h-3" />
                    </span>
                  </div>
                  <p className="font-mono text-[10px] font-bold px-1.5 py-1 truncate">{p.id}</p>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Visual History List */}
        <div className="studio-card p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-[var(--ink-2)]">
              Últimos looks usados
            </span>
            {history.length > 0 && (
              <button
                type="button"
                onClick={onClearHistory}
                className="text-xs font-semibold text-[var(--bad)] cursor-pointer"
              >
                Limpar histórico
              </button>
            )}
          </div>

          {history.length === 0 ? (
            <div className="p-6 text-center rounded-xl bg-[var(--surface-2)] text-xs text-[var(--ink-2)]">
              Clique em <strong>“Vou usar hoje”</strong> na aba Hoje ou no Montador para registrar seus looks.
            </div>
          ) : (
            <div className="space-y-2 max-h-[420px] overflow-y-auto pr-1">
              {history.slice(0, 20).map((h) => {
                const ids = [h.top_id, h.layer_id, h.bottom_id, h.shoe_id].filter(Boolean) as string[];
                const dt = new Date(h.worn_at).toLocaleDateString("pt-BR", {
                  day: "2-digit",
                  month: "2-digit",
                  hour: "2-digit",
                  minute: "2-digit",
                });
                return (
                  <div
                    key={h.id}
                    className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-[var(--surface-2)]"
                  >
                    <div className="flex items-center gap-2.5">
                      <div className="flex -space-x-2">
                        {ids.slice(0, 4).map((id) => (
                          <div
                            key={id}
                            className="w-8 h-10 rounded-md overflow-hidden border border-[var(--surface-1)] studio-mat"
                          >
                            {photoUrls[id] ? (
                              <img
                                src={photoUrls[id]}
                                alt={id}
                                className="w-full h-full object-contain p-0.5"
                              />
                            ) : (
                              <div
                                className="w-full h-full"
                                style={{ backgroundColor: byId[id]?.hex || "#888" }}
                              />
                            )}
                          </div>
                        ))}
                      </div>
                      <div>
                        <p className="font-mono text-xs font-bold">{ids.join(" + ")}</p>
                        <p className="text-[11px] text-[var(--ink-2)]">
                          {h.ctx} · {dt}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1">
                      {h.top_id && h.bottom_id && h.shoe_id && (
                        <button
                          type="button"
                          onClick={() =>
                            onLoadInBuilder({
                              T: h.top_id!,
                              L: h.layer_id || null,
                              B: h.bottom_id!,
                              S: h.shoe_id!,
                            })
                          }
                          title="Reabrir no Montador"
                          aria-label="Reabrir look no Montador"
                          className="w-8 h-8 rounded-lg hover:bg-[var(--surface-1)] flex items-center justify-center cursor-pointer"
                        >
                          <Layers className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onDeleteHistoryEntry(h.id)}
                        title="Remover registro"
                        aria-label="Remover registro do histórico"
                        className="w-8 h-8 rounded-lg hover:bg-[var(--surface-1)] text-[var(--ink-3)] hover:text-[var(--bad)] flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Reusable Pieces Wear Counter (Calças / Tricôs / Jaquetas) */}
      <div className="studio-card p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-[var(--ink-2)]">
              Usos desde a última lavagem (calças, bermudas e 2ª camada)
            </span>
            <p className="text-xs text-[var(--ink-2)] mt-0.5">
              Camisetas e camisas vão direto ao cesto após 1 uso. Calças jeans aguentam 4 usos, sarja/tricô 3 usos e bermudas 2 usos.
            </p>
          </div>
          {dueForWashCount > 0 && (
            <span className="px-2.5 py-1 rounded-full bg-[var(--warn-soft)] text-[var(--warn)] text-xs font-bold inline-flex items-center gap-1 tabular-nums">
              <AlertCircle className="w-3.5 h-3.5" />
              {dueForWashCount} {dueForWashCount === 1 ? "pronta" : "prontas"} p/ lavar
            </span>
          )}
        </div>

        {reusableInUse.length === 0 ? (
          <div className="p-4 rounded-xl bg-[var(--surface-2)] text-xs text-[var(--ink-2)]">
            Nenhuma calça, bermuda ou tricô acumulou usos ainda. Ao clicar em <strong>“Vou usar hoje”</strong>, o contador sobe automaticamente aqui.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {reusableInUse.map(({ piece: p, cur, max }) => {
              const due = cur >= max;
              const pct = Math.min(100, Math.round((cur / max) * 100));
              return (
                <div
                  key={p.id}
                  className={`flex items-center justify-between gap-3 p-2.5 rounded-xl border ${
                    due
                      ? "bg-[var(--warn-soft)]/50 border-[var(--warn)]/30"
                      : "bg-[var(--surface-2)] border-transparent"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onInspectPiece(p.id)}
                    className="flex items-center gap-2.5 text-left min-w-0 flex-1 cursor-pointer"
                  >
                    {photoUrls[p.id] && (
                      <img
                        src={photoUrls[p.id]}
                        alt={p.id}
                        className="w-9 h-11 object-contain p-0.5 studio-mat rounded-lg shrink-0"
                      />
                    )}
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono text-xs font-bold">{p.id}</span>
                        <span
                          className={`text-[11px] font-bold tabular-nums ${
                            due ? "text-[var(--warn)]" : "text-[var(--ink-2)]"
                          }`}
                        >
                          {cur}/{max} usos {due ? "· hora de lavar" : ""}
                        </span>
                      </div>
                      <p className="text-xs text-[var(--ink-2)] truncate">{p.name}</p>
                      <div className="h-1.5 rounded-full bg-[var(--surface-3)] overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all ${
                            due ? "bg-[var(--warn)]" : "bg-[var(--accent)]"
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  </button>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => onToggleLaundry(p.id, true)}
                      className={`h-8 px-2.5 rounded-lg text-xs font-semibold cursor-pointer ${
                        due
                          ? "bg-[var(--accent)] text-[var(--accent-ink)]"
                          : "bg-[var(--surface-1)] border border-[var(--line)] text-[var(--ink)]"
                      }`}
                    >
                      Cesto
                    </button>
                    <button
                      type="button"
                      onClick={() => onResetWearSinceWash(p.id)}
                      title="Zerar contador de usos"
                      aria-label={`Zerar usos de ${p.id}`}
                      className="w-8 h-8 rounded-lg hover:bg-[var(--surface-1)] text-[var(--ink-3)] flex items-center justify-center cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Radar de peças encostadas */}
      <div className="studio-card p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-bold uppercase tracking-wider text-[var(--ink-2)]">
            Radar de peças encostadas (0 usos registrados)
          </span>
          <span className="text-xs text-[var(--ink-2)]">Toque para editar ou montar look</span>
        </div>
        {unworn.length === 0 ? (
          <p className="text-xs text-[var(--ink-2)]">
            Todas as suas peças principais já entraram no giro!
          </p>
        ) : (
          <div className="flex gap-2.5 overflow-x-auto pb-1 no-scrollbar">
            {unworn.map((p) => (
              <div key={p.id} className="flex-none w-32">
                <PieceTile
                  piece={p}
                  photoUrl={photoUrls[p.id]}
                  slotLabel={p.cat === "Bermuda" ? "Bermuda" : p.color}
                  onInspect={onInspectPiece}
                />
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
