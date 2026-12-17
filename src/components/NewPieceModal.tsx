import { useCallback, useEffect, useRef, useState } from "react";
import Cropper, { type Area } from "react-easy-crop";
import { Camera, Check, Eraser, X } from "lucide-react";
import { COLOR_PRESETS, type Season } from "../lib/types";
import {
  readFileAsDataUrl,
  removePhotoBackgroundClient,
  renderEditedPhotoBlob,
} from "../lib/imageStudio";

export interface NewPiecePrefill {
  prefix?: "C" | "M" | "P" | "B" | "S" | "A";
  cat?: string;
  name?: string;
  color?: string;
  fam?: string;
  hex?: string;
  form?: number;
  est?: Season;
}

interface NewPieceModalProps {
  open: boolean;
  prefill: NewPiecePrefill | null;
  onClose: () => void;
  onCreate: (payload: {
    prefix: "C" | "M" | "P" | "B" | "S" | "A";
    cat: string;
    name: string;
    color: string;
    fam: string;
    hex: string;
    pat: string;
    form: number;
    est: Season;
    can_layer: boolean;
    photoBlob: Blob | null;
  }) => Promise<void>;
}

const PREFIX_OPTIONS: { prefix: "C" | "M" | "P" | "B" | "S" | "A"; label: string; defaultCat: string }[] = [
  { prefix: "C", label: "Camisa / Camiseta (C)", defaultCat: "Camiseta" },
  { prefix: "M", label: "Moletom / Jaqueta (M)", defaultCat: "3ª Camada" },
  { prefix: "P", label: "Calça (P)", defaultCat: "Calça" },
  { prefix: "B", label: "Bermuda (B)", defaultCat: "Bermuda" },
  { prefix: "S", label: "Calçado (S)", defaultCat: "Calçado" },
  { prefix: "A", label: "Acessório (A)", defaultCat: "Acessório" },
];

export function NewPieceModal({ open, prefill, onClose, onCreate }: NewPieceModalProps) {
  const [prefix, setPrefix] = useState<"C" | "M" | "P" | "B" | "S" | "A">("C");
  const [cat, setCat] = useState("Camiseta");
  const [name, setName] = useState("");
  const [color, setColor] = useState("preto");
  const [fam, setFam] = useState("neutro escuro");
  const [hex, setHex] = useState("#1b1b1b");
  const [pat, setPat] = useState("liso");
  const [form, setForm] = useState(2);
  const [est, setEst] = useState<Season>("ano todo");
  const [canLayer, setCanLayer] = useState(false);

  const [photoSrc, setPhotoSrc] = useState<string | null>(null);
  const [hasAlpha, setHasAlpha] = useState(false);
  const [removingBgLabel, setRemovingBgLabel] = useState<string | null>(null);
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [croppedArea, setCroppedArea] = useState<Area | null>(null);
  const [saving, setSaving] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setPrefix(prefill?.prefix || "C");
    setCat(prefill?.cat || "Camiseta");
    setName(prefill?.name || "");
    setColor(prefill?.color || "preto");
    setFam(prefill?.fam || "neutro escuro");
    setHex(prefill?.hex || "#1b1b1b");
    setPat("liso");
    setForm(prefill?.form || 3);
    setEst(prefill?.est || "ano todo");
    setCanLayer(prefill?.cat === "3ª Camada");
    setPhotoSrc(null);
    setHasAlpha(false);
    setRemovingBgLabel(null);
    setZoom(1);
    setCroppedArea(null);
  }, [open, prefill]);

  const onCropComplete = useCallback((_: Area, pixels: Area) => {
    setCroppedArea(pixels);
  }, []);

  if (!open) return null;

  async function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (!f) return;
    setPhotoSrc(await readFileAsDataUrl(f));
    setHasAlpha(f.type === "image/png" || f.type === "image/webp");
    setZoom(1);
    e.target.value = "";
  }

  async function handleRemoveBg() {
    if (!photoSrc || removingBgLabel) return;
    setRemovingBgLabel("Recortando…");
    try {
      const { dataUrl } = await removePhotoBackgroundClient(photoSrc, (lbl) =>
        setRemovingBgLabel(lbl)
      );
      setPhotoSrc(dataUrl);
      setHasAlpha(true);
      setZoom(1);
      setCrop({ x: 0, y: 0 });
    } catch {
      // Keep original image cleanly
    } finally {
      setRemovingBgLabel(null);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    try {
      let photoBlob: Blob | null = null;
      if (photoSrc) {
        photoBlob = await renderEditedPhotoBlob(photoSrc, {
          croppedAreaPixels: croppedArea,
          rotation: 0,
          brightness: 1,
          contrast: 1,
          preserveAlpha: hasAlpha,
        });
      }
      await onCreate({
        prefix,
        cat,
        name: name.trim(),
        color,
        fam,
        hex,
        pat,
        form,
        est,
        can_layer: canLayer,
        photoBlob,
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
        className="studio-card w-full max-w-xl max-h-[92vh] overflow-y-auto rounded-t-2xl sm:rounded-2xl p-5 sm:p-6 space-y-4"
      >
        <div className="flex items-center justify-between">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--accent)]">
              Cadastrar no Armário
            </p>
            <h2 className="font-serif text-xl font-semibold">Nova peça</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full hover:bg-[var(--surface-2)] flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-[190px_minmax(0,1fr)] gap-4">
          {/* Photo Picker + Crop */}
          <div className="space-y-2">
            <div className="relative aspect-[3/4] rounded-xl overflow-hidden bg-[var(--surface-2)] border border-[var(--line)]">
              {photoSrc ? (
                <Cropper
                  image={photoSrc}
                  crop={crop}
                  zoom={zoom}
                  aspect={3 / 4}
                  onCropChange={setCrop}
                  onZoomChange={setZoom}
                  onCropComplete={onCropComplete}
                />
              ) : (
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="w-full h-full flex flex-col items-center justify-center gap-2 text-[var(--ink-2)] hover:text-[var(--ink)] cursor-pointer p-4 text-center"
                >
                  <Camera className="w-7 h-7" />
                  <span className="text-xs font-semibold">Tirar foto ou escolher da galeria</span>
                </button>
              )}
            </div>
            {photoSrc && (
              <div className="space-y-1.5">
                <div className="flex items-center gap-2">
                  <input
                    type="range"
                    min={1}
                    max={2.4}
                    step={0.05}
                    value={zoom}
                    onChange={(e) => setZoom(Number(e.target.value))}
                    className="flex-1 accent-[var(--accent)]"
                  />
                  <button
                    type="button"
                    onClick={() => fileRef.current?.click()}
                    className="text-xs font-semibold text-[var(--accent)] cursor-pointer"
                  >
                    Trocar
                  </button>
                </div>
                <button
                  type="button"
                  disabled={Boolean(removingBgLabel)}
                  onClick={handleRemoveBg}
                  className="w-full h-8 rounded-lg bg-[var(--surface-2)] hover:bg-[var(--surface-3)] text-[11px] font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
                >
                  <Eraser className="w-3.5 h-3.5 text-[var(--accent)]" />
                  <span>{removingBgLabel || (hasAlpha ? "Fundo removido" : "Remover fundo")}</span>
                </button>
              </div>
            )}
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              capture="environment"
              onChange={handleFile}
              className="hidden"
            />
          </div>

          {/* Metadata Fields */}
          <div className="space-y-3">
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-[var(--ink-2)] mb-1">
                Grupo / ID automático
              </label>
              <select
                value={prefix}
                onChange={(e) => {
                  const p = e.target.value as typeof prefix;
                  setPrefix(p);
                  const found = PREFIX_OPTIONS.find((o) => o.prefix === p);
                  if (found) setCat(found.defaultCat);
                  setCanLayer(p === "M");
                }}
                className="w-full h-9 px-2.5 rounded-xl bg-[var(--surface-2)] border border-[var(--line)] text-xs font-semibold"
              >
                {PREFIX_OPTIONS.map((o) => (
                  <option key={o.prefix} value={o.prefix}>
                    {o.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-[var(--ink-2)] mb-1">
                Descrição curta
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ex.: Chino cáqui slim (Hering)"
                className="w-full h-9 px-3 rounded-xl bg-[var(--surface-2)] border border-[var(--line)] text-sm"
              />
            </div>

            <div>
              <span className="block text-[11px] font-bold uppercase tracking-wider text-[var(--ink-2)] mb-1">
                Cor ({color})
              </span>
              <div className="flex flex-wrap gap-1.5">
                {COLOR_PRESETS.slice(0, 18).map((cp) => (
                  <button
                    key={cp.color}
                    type="button"
                    title={cp.label}
                    onClick={() => {
                      setColor(cp.color);
                      setFam(cp.fam);
                      setHex(cp.hex);
                    }}
                    className={`w-6 h-6 rounded-full border cursor-pointer ${
                      color === cp.color ? "ring-2 ring-[var(--accent)] ring-offset-2 ring-offset-[var(--surface-1)]" : ""
                    }`}
                    style={{ backgroundColor: cp.hex, borderColor: "var(--swatch-ring)" }}
                  />
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-[var(--ink-2)] mb-1">
                  Formalidade (1–5)
                </label>
                <select
                  value={form}
                  onChange={(e) => setForm(Number(e.target.value))}
                  className="w-full h-9 px-2.5 rounded-xl bg-[var(--surface-2)] border border-[var(--line)] text-xs font-semibold"
                >
                  <option value={1}>1 — Casa</option>
                  <option value={2}>2 — Casual</option>
                  <option value={3}>3 — Arrumado</option>
                  <option value={4}>4 — Smart</option>
                  <option value={5}>5 — Social</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-[var(--ink-2)] mb-1">
                  Estação
                </label>
                <select
                  value={est}
                  onChange={(e) => setEst(e.target.value as Season)}
                  className="w-full h-9 px-2.5 rounded-xl bg-[var(--surface-2)] border border-[var(--line)] text-xs font-semibold"
                >
                  <option value="calor">Calor</option>
                  <option value="ano todo">Ano todo</option>
                  <option value="frio">Frio</option>
                </select>
              </div>
            </div>
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-2 border-t border-[var(--line)]">
          <button
            type="button"
            onClick={onClose}
            className="h-10 px-4 rounded-xl bg-[var(--surface-2)] text-sm font-semibold cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={saving}
            className="h-10 px-5 rounded-xl bg-[var(--accent)] text-[var(--accent-ink)] text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            <Check className="w-4 h-4" />
            <span>{saving ? "Salvando…" : "Adicionar ao armário"}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
