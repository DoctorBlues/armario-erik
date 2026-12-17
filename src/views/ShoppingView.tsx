import { useMemo, useState } from "react";
import { Check, Edit3, Palette, Plus, ShoppingCart, Sparkles, Trash2 } from "lucide-react";
import { PieceTile } from "../components/PieceTile";
import type { NewPiecePrefill } from "../components/NewPieceModal";
import { evaluateStoreCandidate, simulatePurchase } from "../lib/engine";
import { LACUNAS, type Decision, type Piece } from "../lib/types";

interface ShoppingViewProps {
  pieces: Piece[];
  photoUrls: Record<string, string>;
  bought: Record<string, boolean>;
  triageDone: Record<string, boolean>;
  onToggleBought: (id: string) => void;
  onToggleTriageDone: (id: string) => void;
  onUpdatePiece: (id: string, patch: Partial<Piece>) => Promise<void>;
  onInspectPiece: (id: string) => void;
  onAddGapToWardrobe: (prefill: NewPiecePrefill) => void;
  onOpenRapidReview: () => void;
}

export function ShoppingView({
  pieces,
  photoUrls,
  bought,
  triageDone,
  onToggleBought,
  onToggleTriageDone,
  onUpdatePiece,
  onInspectPiece,
  onAddGapToWardrobe,
  onOpenRapidReview,
}: ShoppingViewProps) {
  const [subtab, setSubtab] = useState<"store" | "triage" | "palette">("store");
  const [selectedGapId, setSelectedGapId] = useState("BUY01");

  // Store Simulator
  const [storeKind, setStoreKind] = useState("3ª Camada");
  const [storeColor, setStoreColor] = useState("oliva");
  const [storePat, setStorePat] = useState("liso");
  const [storeForm, setStoreForm] = useState(3);

  const storeEval = useMemo(
    () => evaluateStoreCandidate(pieces, { kind: storeKind, color: storeColor, pat: storePat, form: storeForm }),
    [pieces, storeKind, storeColor, storePat, storeForm]
  );

  const activeGap = LACUNAS.find((l) => l.id === selectedGapId && l.sim) || LACUNAS[0];
  const activeGapSim = useMemo(
    () => (activeGap.sim ? simulatePurchase(pieces, activeGap.sim) : null),
    [pieces, activeGap]
  );

  const darkJeans = ["P02", "P06", "P08", "P11"]
    .map((id) => pieces.find((p) => p.id === id))
    .filter(Boolean) as Piece[];

  const pendingPieces = pieces.filter((p) => p.decisao === "Revisar" || p.decisao === "Doar");

  const clothes = pieces.filter((p) => /^[CMPB]/.test(p.id));
  const lum = (h: string) => {
    let clean = (h || "#888").replace("#", "");
    if (clean.length === 3) clean = clean.split("").map((c) => c + c).join("");
    const n = parseInt(clean, 16);
    return 0.2126 * ((n >> 16) & 255) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255);
  };
  const paletteSorted = [...clothes].sort((a, b) => lum(a.hex) - lum(b.hex));
  const famGroups = useMemo(() => {
    const map: Record<string, Piece[]> = {};
    clothes.forEach((p) => {
      (map[p.fam] = map[p.fam] || []).push(p);
    });
    return Object.entries(map).sort((a, b) => b[1].length - a[1].length);
  }, [clothes]);

  const famColors: Record<string, string> = {
    "neutro escuro": "#1f2430",
    "neutro claro": "#dfd8c8",
    "neutro médio": "#8d8f92",
    jeans: "#3c5a88",
    azul: "#5d93d0",
    terroso: "#b5653f",
    verde: "#6f865d",
    pastel: "#cfc5df",
    "quente vivo": "#ec7a2a",
    torcida: "#1f7a3d",
    estampa: "#d4762a",
  };

  return (
    <div className="space-y-4">
      <div>
        <h2 className="font-serif text-2xl sm:text-3xl font-semibold">Compras &amp; Triagem</h2>
        <p className="text-xs sm:text-sm text-[var(--ink-2)]">
          Simule compras antes de passar no caixa, compare os 4 jeans escuros e resolva pendências do armário.
        </p>
      </div>

      <div className="relative z-10 inline-flex bg-[var(--surface-2)] p-1 rounded-xl gap-1">
          {[
            { key: "store" as const, label: "Loja & Prioridades", icon: ShoppingCart },
            { key: "triage" as const, label: "Triagem & Jeans", icon: Sparkles },
            { key: "palette" as const, label: "Paleta", icon: Palette },
          ].map(({ key, label, icon: Icon }) => (
            <button
              key={key}
              type="button"
              onClick={() => setSubtab(key)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                subtab === key
                  ? "bg-[var(--surface-1)] text-[var(--ink)] shadow-xs"
                  : "text-[var(--ink-2)]"
              }`}
            >
              <Icon className="w-3.5 h-3.5 pointer-events-none" />
              <span className="pointer-events-none">{label}</span>
            </button>
          ))}
      </div>

      {subtab === "store" && (
        <div className="space-y-5">
          {/* Modo Estou na Loja */}
          <div className="studio-card p-4 sm:p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--accent)]">
                  Modo Estou na Loja
                </p>
                <h3 className="font-serif text-xl font-semibold">
                  Testar qualquer peça antes de comprar
                </h3>
              </div>
              <span
                className={`px-2.5 py-1 rounded-full text-xs font-bold tabular-nums ${
                  storeEval.buyLevel === "ok"
                    ? "bg-[var(--ok-soft)] text-[var(--ok)]"
                    : "bg-[var(--warn-soft)] text-[var(--warn)]"
                }`}
              >
                +{storeEval.newCombos.toLocaleString("pt-BR")} combinações
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <label className="text-xs font-semibold">
                Tipo
                <select
                  value={storeKind}
                  onChange={(e) => setStoreKind(e.target.value)}
                  className="mt-1 w-full h-9 px-2.5 rounded-xl bg-[var(--surface-2)] border border-[var(--line)] text-xs"
                >
                  <option value="3ª Camada">3ª Camada / Jaqueta</option>
                  <option value="Calça">Calça</option>
                  <option value="Calçado">Calçado</option>
                  <option value="Camiseta">Camiseta</option>
                  <option value="Camisa ML">Camisa Manga Longa</option>
                  <option value="Bermuda">Bermuda</option>
                </select>
              </label>
              <label className="text-xs font-semibold">
                Cor
                <select
                  value={storeColor}
                  onChange={(e) => setStoreColor(e.target.value)}
                  className="mt-1 w-full h-9 px-2.5 rounded-xl bg-[var(--surface-2)] border border-[var(--line)] text-xs"
                >
                  {["oliva", "marinho", "caramelo", "cáqui", "branco", "preto", "off-white", "vinho", "cinza", "jeans escuro", "azul-claro", "ferrugem", "bege"].map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-xs font-semibold">
                Padrão
                <select
                  value={storePat}
                  onChange={(e) => setStorePat(e.target.value)}
                  className="mt-1 w-full h-9 px-2.5 rounded-xl bg-[var(--surface-2)] border border-[var(--line)] text-xs"
                >
                  <option value="liso">Liso</option>
                  <option value="listrado">Listrado</option>
                  <option value="estampa grande">Estampado</option>
                </select>
              </label>
              <label className="text-xs font-semibold">
                Formalidade
                <select
                  value={storeForm}
                  onChange={(e) => setStoreForm(Number(e.target.value))}
                  className="mt-1 w-full h-9 px-2.5 rounded-xl bg-[var(--surface-2)] border border-[var(--line)] text-xs"
                >
                  <option value={2}>2 — Casual</option>
                  <option value={3}>3 — Arrumado</option>
                  <option value={4}>4 — Smart</option>
                  <option value={5}>5 — Social</option>
                </select>
              </label>
            </div>

            <div className="p-3.5 rounded-xl bg-[var(--surface-2)] space-y-2 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`px-2.5 py-0.5 rounded-full font-bold ${
                    storeEval.buyLevel === "ok"
                      ? "bg-[var(--ok-soft)] text-[var(--ok)]"
                      : "bg-[var(--warn-soft)] text-[var(--warn)]"
                  }`}
                >
                  {storeEval.buyVerdict}
                </span>
                <span className="font-semibold text-[var(--ink)]">{storeEval.simItem.name}</span>
              </div>
              <p className="text-[var(--ink-2)]">{storeEval.paletteVerdict}</p>
              <p className="text-[var(--ink-2)]">{storeEval.redundancyNote}</p>

              {storeEval.samples.length > 0 && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2">
                  {storeEval.samples.slice(0, 2).map((s, idx) => {
                    const pcs = [
                      { label: "Base", piece: s.t },
                      s.layer ? { label: "3ª Camada", piece: s.layer } : null,
                      { label: "Baixo", piece: s.b },
                      { label: "Calçado", piece: s.s },
                    ].filter(Boolean) as { label: string; piece: Piece }[];
                    return (
                      <div key={idx} className="p-2.5 rounded-xl bg-[var(--surface-1)] grid grid-cols-3 sm:grid-cols-4 gap-2">
                        {pcs.map((x) => (
                          <PieceTile
                            key={x.label}
                            piece={x.piece}
                            photoUrl={photoUrls[x.piece.id]}
                            slotLabel={x.label}
                            compact
                          />
                        ))}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* 8 Diagnostic Priorities */}
          <div className="studio-card p-4 sm:p-5 space-y-4">
            <p className="text-xs font-bold uppercase tracking-wider text-[var(--ink-2)]">
              Prioridades do Diagnóstico
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {LACUNAS.map((lac) => {
                const simRes = lac.sim ? simulatePurchase(pieces, lac.sim) : null;
                const isSel = selectedGapId === lac.id;
                const isBought = Boolean(bought[lac.id]);
                return (
                  <div
                    key={lac.id}
                    className={`p-4 rounded-xl bg-[var(--surface-2)] flex flex-col gap-2.5 transition ${
                      isSel ? "ring-2 ring-[var(--accent)]" : ""
                    } ${isBought ? "opacity-60" : ""}`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--warn)]">
                        Prioridade #{lac.prioridade}
                      </span>
                      {simRes && (
                        <span className="px-2 py-0.5 rounded-full bg-[var(--ok-soft)] text-[var(--ok)] text-xs font-bold tabular-nums">
                          +{simRes.newCombos} looks
                        </span>
                      )}
                    </div>
                    <h4 className="font-semibold text-sm">{lac.titulo}</h4>
                    <p className="text-xs text-[var(--ink-2)]">{lac.motivo}</p>
                    <div className="flex flex-wrap gap-1.5 mt-auto pt-1">
                      {lac.sim && (
                        <button
                          type="button"
                          onClick={() => setSelectedGapId(lac.id)}
                          className={`h-8 px-3 rounded-lg text-xs font-semibold cursor-pointer ${
                            isSel
                              ? "bg-[var(--accent)] text-[var(--accent-ink)]"
                              : "bg-[var(--surface-1)]"
                          }`}
                        >
                          Ver looks
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onToggleBought(lac.id)}
                        className="h-8 px-2.5 rounded-lg bg-[var(--surface-1)] text-xs font-semibold cursor-pointer"
                      >
                        {isBought ? "Comprado ✓" : "Marcar comprado"}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onAddGapToWardrobe({
                            prefix: lac.prefix || "C",
                            cat: lac.sim?.cat || lac.categoria,
                            name: lac.titulo,
                            color: lac.sim?.color || "preto",
                            fam: lac.sim?.fam || "neutro escuro",
                            hex: lac.sim?.hex || "#1b1b1b",
                            form: lac.sim?.form || 3,
                            est: (lac.sim?.est as "calor" | "ano todo" | "frio") || "ano todo",
                          })
                        }
                        className="h-8 px-2.5 rounded-lg bg-[var(--accent-soft)] text-[var(--accent)] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                        <span>Cadastrar</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {activeGapSim && activeGapSim.samples.length > 0 && (
              <div className="pt-4 border-t border-[var(--line)] space-y-3">
                <p className="text-xs font-bold uppercase tracking-wider text-[var(--accent)]">
                  Exemplos desbloqueados por: {activeGap.titulo} (+{activeGapSim.newCombos} combinações)
                </p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {activeGapSim.samples.slice(0, 2).map((s, i) => {
                    const pcs = [
                      { label: "Base", piece: s.t },
                      s.layer ? { label: "3ª Camada", piece: s.layer } : null,
                      { label: "Baixo", piece: s.b },
                      { label: "Calçado", piece: s.s },
                    ].filter(Boolean) as { label: string; piece: Piece }[];
                    return (
                      <div key={i} className="p-3 rounded-xl bg-[var(--surface-2)] grid grid-cols-3 sm:grid-cols-4 gap-2">
                        {pcs.map((x) => (
                          <PieceTile
                            key={x.label}
                            piece={x.piece}
                            photoUrl={photoUrls[x.piece.id]}
                            slotLabel={x.label}
                          />
                        ))}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {subtab === "triage" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Actionable 4 Dark Jeans Matrix */}
          <div className="studio-card p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--warn)]">
                  Comparativo Direto
                </p>
                <h3 className="font-serif text-lg font-semibold">
                  4 jeans escuros parecidos — fique com os 2 melhores
                </h3>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              {darkJeans.map((p) => (
                <div
                  key={p.id}
                  className={`p-2.5 rounded-xl bg-[var(--surface-2)] space-y-2 ${
                    p.decisao === "Doar" ? "opacity-55" : ""
                  }`}
                >
                  <PieceTile
                    piece={p}
                    photoUrl={photoUrls[p.id]}
                    slotLabel={p.decisao}
                    onInspect={onInspectPiece}
                  />
                  <div className="grid grid-cols-2 gap-1.5">
                    {(["Manter", "Doar"] as Decision[]).map((d) => (
                      <button
                        key={d}
                        type="button"
                        onClick={() => onUpdatePiece(p.id, { decisao: d })}
                        className={`h-7 rounded-lg text-[11px] font-semibold cursor-pointer ${
                          p.decisao === d
                            ? d === "Manter"
                              ? "bg-[var(--ok)] text-white"
                              : "bg-[var(--bad)] text-white"
                            : "bg-[var(--surface-1)] text-[var(--ink-2)]"
                        }`}
                      >
                        {d}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Actionable Triage Checklist */}
          <div className="studio-card p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--accent)]">
                  Pendências do Diagnóstico
                </p>
                <h3 className="font-serif text-lg font-semibold">
                  Peças em Revisão / Doar ({pendingPieces.length})
                </h3>
              </div>
              <button
                type="button"
                onClick={onOpenRapidReview}
                className="h-8 px-3 rounded-lg bg-[var(--accent)] text-[var(--accent-ink)] text-xs font-semibold cursor-pointer"
              >
                Modo Triagem
              </button>
            </div>

            <div className="space-y-2">
              {pendingPieces.map((p) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-[var(--surface-2)]"
                >
                  <button
                    type="button"
                    onClick={() => onInspectPiece(p.id)}
                    className="flex items-center gap-2.5 text-left cursor-pointer min-w-0"
                  >
                    {photoUrls[p.id] && (
                      <img
                        src={photoUrls[p.id]}
                        alt={p.id}
                        className="w-9 h-11 object-contain p-0.5 studio-mat rounded-lg shrink-0"
                      />
                    )}
                    <div className="min-w-0">
                      <p className="font-mono text-xs font-bold">
                        {p.id} ·{" "}
                        <span className={p.decisao === "Doar" ? "text-[var(--bad)]" : "text-[var(--warn)]"}>
                          {p.decisao}
                        </span>
                      </p>
                      <p className="text-xs text-[var(--ink-2)] truncate">{p.name}</p>
                      {(p.obs || p.estado) && (
                        <p className="text-[11px] text-[var(--ink-3)] truncate">{p.obs || p.estado}</p>
                      )}
                    </div>
                  </button>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => onUpdatePiece(p.id, { decisao: "Manter" })}
                      title="Marcar Manter"
                      aria-label={`Marcar ${p.id} como Manter`}
                      className="w-8 h-8 rounded-lg bg-[var(--ok-soft)] text-[var(--ok)] flex items-center justify-center cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onUpdatePiece(p.id, { decisao: "Doar" })}
                      title="Marcar Doar"
                      aria-label={`Marcar ${p.id} como Doar`}
                      className="w-8 h-8 rounded-lg bg-[var(--bad-soft)] text-[var(--bad)] flex items-center justify-center cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onInspectPiece(p.id)}
                      title="Editar peça"
                      aria-label={`Editar ${p.id}`}
                      className="w-8 h-8 rounded-lg bg-[var(--surface-1)] flex items-center justify-center cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}

              {/* Extra maintenance tasks */}
              {[
                { id: "TASK_S03", label: "S03 · Limpar Adidas NY 90 branco e trocar cadarço antes de comprar outro" },
                { id: "TASK_A04", label: "A04 · Fotografar boné branco usando o botão Foto no editor da peça" },
              ].map((task) => {
                const done = Boolean(triageDone[task.id]);
                return (
                  <label
                    key={task.id}
                    className={`flex items-center gap-2.5 p-2.5 rounded-xl bg-[var(--surface-2)] text-xs cursor-pointer ${
                      done ? "opacity-55 line-through" : ""
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={done}
                      onChange={() => onToggleTriageDone(task.id)}
                      className="w-4 h-4 accent-[var(--accent)]"
                    />
                    <span>{task.label}</span>
                  </label>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {subtab === "palette" && (
        <div className="studio-card p-5 space-y-4">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--accent)]">
              Paleta Pessoal · Alto Contraste
            </p>
            <h3 className="font-serif text-xl font-semibold">Mapa de Cores do Acervo</h3>
            <p className="text-xs sm:text-sm text-[var(--ink-2)] mt-1">
              <strong>Funciona muito bem:</strong> marinho, preto, vinho, verde-oliva, azul royal, contrastes claro + escuro e terrosos (ferrugem/caramelo).{" "}
              <strong>Metais:</strong> prata/aço (óculos A05 + fivela A01).
            </p>
          </div>

          <div className="flex h-9 rounded-xl overflow-hidden border border-[var(--line)]">
            {paletteSorted.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => onInspectPiece(p.id)}
                title={`${p.id} · ${p.name}`}
                className="flex-1 h-full cursor-pointer"
                style={{ backgroundColor: p.hex }}
              />
            ))}
          </div>

          <div className="space-y-2">
            {famGroups.map(([fam, arr]) => {
              const max = famGroups[0]?.[1].length || 1;
              return (
                <div key={fam} className="grid grid-cols-[120px_1fr_32px] items-center gap-3 text-xs">
                  <span className="capitalize font-medium text-[var(--ink-2)] truncate">{fam}</span>
                  <div className="h-3 rounded-full bg-[var(--surface-2)] overflow-hidden">
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${(arr.length / max) * 100}%`,
                        backgroundColor: famColors[fam] || "#888",
                      }}
                    />
                  </div>
                  <strong className="font-mono text-right tabular-nums">{arr.length}</strong>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
