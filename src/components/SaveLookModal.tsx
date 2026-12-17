import { useEffect, useMemo, useState } from "react";
import { BookmarkPlus, Check, X } from "lucide-react";
import { generateOutfitTitle, isBaseTop, isBottom, isLayer, isShoe } from "../lib/engine";
import type { Look, Piece } from "../lib/types";

export interface SaveLookDraft {
  id?: number;
  titulo: string;
  contexto: string;
  cima: string;
  camada: string;
  baixo: string;
  calcado: string;
  motivo: string;
}

interface SaveLookModalProps {
  open: boolean;
  initial: SaveLookDraft | null;
  pieces: Piece[];
  photoUrls: Record<string, string>;
  onClose: () => void;
  onSave: (look: Omit<Look, "user_id">) => Promise<void>;
}

const CONTEXT_PRESETS = [
  "Consultório",
  "Plantão / Hospital",
  "Vídeo",
  "Dia a dia",
  "Noite",
  "Fim de semana",
  "Frio",
  "Calor",
];

export function SaveLookModal({
  open,
  initial,
  pieces,
  photoUrls,
  onClose,
  onSave,
}: SaveLookModalProps) {
  const [titulo, setTitulo] = useState("");
  const [contexto, setContexto] = useState("Dia a dia");
  const [cima, setCima] = useState("");
  const [camada, setCamada] = useState("");
  const [baixo, setBaixo] = useState("");
  const [calcado, setCalcado] = useState("");
  const [motivo, setMotivo] = useState("");
  const [saving, setSaving] = useState(false);

  const byId = useMemo(() => Object.fromEntries(pieces.map((p) => [p.id, p])), [pieces]);
  const tops = useMemo(() => pieces.filter((p) => isBaseTop(p) && p.decisao !== "Doar"), [pieces]);
  const layers = useMemo(() => pieces.filter((p) => isLayer(p) && p.decisao !== "Doar"), [pieces]);
  const bottoms = useMemo(() => pieces.filter((p) => isBottom(p) && p.decisao !== "Doar"), [pieces]);
  const shoes = useMemo(() => pieces.filter((p) => isShoe(p) && p.decisao !== "Doar"), [pieces]);

  useEffect(() => {
    if (!open || !initial) return;
    setTitulo(initial.titulo || "");
    setContexto(initial.contexto || "Dia a dia");
    setCima(initial.cima || "");
    setCamada(initial.camada || "");
    setBaixo(initial.baixo || "");
    setCalcado(initial.calcado || "");
    setMotivo(initial.motivo || "");
  }, [open, initial]);

  if (!open || !initial) return null;

  const isEditing = typeof initial.id === "number";
  const mLayer = (camada || "").match(/\b([MC]\d{2})\b/);
  const layerId = mLayer ? mLayer[1] : "";
  const previewIds = [cima, layerId, baixo, calcado].filter(Boolean);

  const autoTitle =
    byId[cima] && byId[baixo]
      ? generateOutfitTitle(byId[cima], byId[baixo], layerId ? byId[layerId] : null)
      : [cima, baixo].filter(Boolean).join(" + ");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!cima) return;
    setSaving(true);
    try {
      await onSave({
        ...(isEditing ? { id: initial!.id } : {}),
        titulo: titulo.trim() || autoTitle,
        contexto: contexto.trim() || "Dia a dia",
        cima,
        camada: camada.trim(),
        baixo,
        calcado,
        motivo: motivo.trim(),
      });
      onClose();
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex items-end sm:items-center justify-center sm:p-4"
      onClick={onClose}
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="studio-card w-full max-w-lg max-h-[92vh] overflow-y-auto rounded-t-2xl sm:rounded-2xl p-5 sm:p-6 space-y-4"
      >
        <div className="flex items-center justify-between gap-2">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--accent)] inline-flex items-center gap-1">
              <BookmarkPlus className="w-3.5 h-3.5" />
              <span>{isEditing ? "Editar Lookbook" : "Salvar no Lookbook"}</span>
            </p>
            <h2 className="font-serif text-xl font-semibold">
              {isEditing ? "Ajustar look salvo" : "Guardar combinação na nuvem"}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full hover:bg-[var(--surface-2)] flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Visual Strip */}
        <div className="grid grid-cols-4 gap-2">
          {previewIds.map((id) => {
            const p = byId[id];
            if (!p) return null;
            return (
              <div key={id} className="rounded-xl overflow-hidden bg-[var(--surface-2)] border border-[var(--line)]">
                <div className="aspect-[3/4] studio-mat flex items-center justify-center overflow-hidden">
                  {photoUrls[id] ? (
                    <img
                      src={photoUrls[id]}
                      alt={p.name}
                      className="w-full h-full object-contain p-1.5 cutout-img"
                    />
                  ) : (
                    <span className="font-mono text-xs font-bold">{id}</span>
                  )}
                </div>
                <p className="font-mono text-[10px] font-bold text-center py-1 bg-[var(--surface-1)] truncate px-1">
                  {id}
                </p>
              </div>
            );
          })}
        </div>

        <div className="space-y-3">
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-[var(--ink-2)] mb-1">
              Título do look
            </label>
            <input
              type="text"
              value={titulo}
              onChange={(e) => setTitulo(e.target.value)}
              placeholder={autoTitle}
              className="w-full h-9 px-3 rounded-xl bg-[var(--surface-2)] border border-[var(--line)] text-sm"
            />
          </div>

          <div>
            <span className="block text-[11px] font-bold uppercase tracking-wider text-[var(--ink-2)] mb-1.5">
              Contexto / Ocasião
            </span>
            <div className="flex flex-wrap gap-1.5">
              {CONTEXT_PRESETS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setContexto(c)}
                  className={`h-7 px-2.5 rounded-full text-xs font-semibold cursor-pointer transition ${
                    contexto === c
                      ? "bg-[var(--accent)] text-[var(--accent-ink)]"
                      : "bg-[var(--surface-2)] text-[var(--ink-2)] hover:text-[var(--ink)]"
                  }`}
                >
                  {c}
                </button>
              ))}
            </div>
          </div>

          {isEditing && (
            <div className="grid grid-cols-2 gap-2 pt-1">
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-[var(--ink-2)] mb-1">
                  Base (Cima)
                </label>
                <select
                  value={cima}
                  onChange={(e) => setCima(e.target.value)}
                  className="w-full h-9 px-2 rounded-xl bg-[var(--surface-2)] border border-[var(--line)] text-xs font-semibold"
                >
                  {tops.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.id} · {p.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-[var(--ink-2)] mb-1">
                  Baixo
                </label>
                <select
                  value={baixo}
                  onChange={(e) => setBaixo(e.target.value)}
                  className="w-full h-9 px-2 rounded-xl bg-[var(--surface-2)] border border-[var(--line)] text-xs font-semibold"
                >
                  <option value="">Nenhum</option>
                  {bottoms.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.id} · {p.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-[var(--ink-2)] mb-1">
                  2ª Camada (opcional)
                </label>
                <select
                  value={layerId}
                  onChange={(e) => setCamada(e.target.value ? `${e.target.value} (${byId[e.target.value]?.name || ""})` : "")}
                  className="w-full h-9 px-2 rounded-xl bg-[var(--surface-2)] border border-[var(--line)] text-xs font-semibold"
                >
                  <option value="">Sem 2ª camada</option>
                  {layers.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.id} · {p.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-[var(--ink-2)] mb-1">
                  Calçado
                </label>
                <select
                  value={calcado}
                  onChange={(e) => setCalcado(e.target.value)}
                  className="w-full h-9 px-2 rounded-xl bg-[var(--surface-2)] border border-[var(--line)] text-xs font-semibold"
                >
                  <option value="">Nenhum</option>
                  {shoes.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.id} · {p.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-[var(--ink-2)] mb-1">
              Detalhe / Camada / Dica rápida
            </label>
            <input
              type="text"
              value={camada}
              onChange={(e) => setCamada(e.target.value)}
              placeholder="Ex.: Manga dobrada 2x + cinto A01, ou M05 por cima"
              className="w-full h-9 px-3 rounded-xl bg-[var(--surface-2)] border border-[var(--line)] text-xs sm:text-sm"
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-[var(--ink-2)] mb-1">
              Por que funciona / Nota pessoal
            </label>
            <textarea
              rows={2}
              value={motivo}
              onChange={(e) => setMotivo(e.target.value)}
              placeholder="Ex.: Ótimo para jantar em Pelotas ou vídeo sem moiré."
              className="w-full p-2.5 rounded-xl bg-[var(--surface-2)] border border-[var(--line)] text-xs sm:text-sm resize-none"
            />
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-2 border-t border-[var(--line)]">
          <button
            type="button"
            onClick={onClose}
            className="h-9 px-4 rounded-xl bg-[var(--surface-2)] text-xs font-semibold cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={saving}
            className="h-9 px-5 rounded-xl bg-[var(--accent)] text-[var(--accent-ink)] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            <Check className="w-4 h-4" />
            <span>{saving ? "Salvando…" : isEditing ? "Salvar alterações" : "Salvar no Lookbook"}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
