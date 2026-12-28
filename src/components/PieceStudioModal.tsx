import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Cropper, { type Area } from "react-easy-crop";
import {
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  Crop,
  Eraser,
  Layers,
  Pin,
  RotateCcw,
  RotateCw,
  ShoppingBag,
  SlidersHorizontal,
  Sparkles,
  Star,
  Sun,
  Video,
  X,
} from "lucide-react";
import {
  CATEGORIES,
  COLOR_PRESETS,
  PATTERNS,
  type Decision,
  type FitMode,
  type Piece,
  type Season,
  type VideoFlag,
} from "../lib/types";
import {
  countPairingsFor,
  getBestMatchesForPiece,
  isBaseTop,
  isBottom,
  isLayer,
  isMoirePiece,
  isShoe,
  isTop,
  isTopVideoPiece,
} from "../lib/engine";
import {
  readFileAsDataUrl,
  removePhotoBackgroundClient,
  renderEditedPhotoBlob,
} from "../lib/imageStudio";

interface PieceStudioModalProps {
  piece: Piece | null;
  pieces: Piece[];
  photoUrls: Record<string, string>;
  onClose: () => void;
  onSelectPiece: (id: string) => void;
  onSavePiece: (id: string, patch: Partial<Piece>) => Promise<{ ok: boolean; queued?: boolean } | void>;
  onUploadPhoto: (id: string, blob: Blob, fitMode?: FitMode) => Promise<void>;
  onUseInBuilder: (id: string, asLayer?: boolean) => void;
  onPairInBuilder?: (idA: string, idB: string) => void;
  onUseAsAnchorToday: (id: string) => void;
  onNotify: (msg: string) => void;
}

export function PieceStudioModal({
  piece,
  pieces,
  photoUrls,
  onClose,
  onSelectPiece,
  onSavePiece,
  onUploadPhoto,
  onUseInBuilder,
  onPairInBuilder,
  onUseAsAnchorToday,
  onNotify,
}: PieceStudioModalProps) {
  const [draft, setDraft] = useState<Piece | null>(null);
  const [sheetTab, setSheetTab] = useState<"view" | "edit">("view");
  const [savingMeta, setSavingMeta] = useState(false);
  const [savedLabel, setSavedLabel] = useState<string>("");

  // Photo studio state
  const [editingPhoto, setEditingPhoto] = useState(false);
  const [localSrc, setLocalSrc] = useState<string | null>(null);
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [brightness, setBrightness] = useState(1);
  const [contrast, setContrast] = useState(1);
  const [croppedArea, setCroppedArea] = useState<Area | null>(null);
  const [savingPhoto, setSavingPhoto] = useState(false);
  const [localHasAlpha, setLocalHasAlpha] = useState(false);
  const [removingBgLabel, setRemovingBgLabel] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!piece) {
      setDraft(null);
      return;
    }
    setDraft({ ...piece });
    setSheetTab("view");
    setEditingPhoto(false);
    setLocalSrc(null);
    setLocalHasAlpha(false);
    setRemovingBgLabel(null);
    setCrop({ x: 0, y: 0 });
    setZoom(1);
    setRotation(0);
    setBrightness(1);
    setContrast(1);
    setCroppedArea(null);
    setSavedLabel("");
  }, [piece?.id]);

  const { prevId, nextId } = useMemo(() => {
    if (!piece) return { prevId: null, nextId: null };
    const idx = pieces.findIndex((p) => p.id === piece.id);
    return {
      prevId: idx > 0 ? pieces[idx - 1].id : null,
      nextId: idx >= 0 && idx < pieces.length - 1 ? pieces[idx + 1].id : null,
    };
  }, [pieces, piece?.id]);

  useEffect(() => {
    if (!piece) return;
    function onKey(e: KeyboardEvent) {
      const tag = (e.target as HTMLElement)?.tagName;
      if (e.key === "Escape") onClose();
      if (tag === "INPUT" || tag === "TEXTAREA") return;
      if (e.key === "ArrowLeft" && prevId) onSelectPiece(prevId);
      if (e.key === "ArrowRight" && nextId) onSelectPiece(nextId);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [piece?.id, prevId, nextId, onClose, onSelectPiece]);

  const onCropComplete = useCallback((_: Area, pixels: Area) => {
    setCroppedArea(pixels);
  }, []);

  const previewPieces = useMemo(
    () => (draft ? pieces.map((p) => (p.id === draft.id ? draft : p)) : pieces),
    [pieces, draft]
  );

  const matches = useMemo(() => {
    if (!draft) return [];
    return getBestMatchesForPiece(previewPieces, draft, 6);
  }, [draft, previewPieces]);

  if (!piece || !draft) return null;

  const activePhotoSrc = localSrc || photoUrls[piece.id] || null;
  const isCutout =
    localHasAlpha ||
    Boolean(piece.photo_path && /\.(webp|png)(\?|$)/i.test(piece.photo_path));
  const isContain =
    isCutout ||
    draft.fit_mode === "contain" ||
    (draft.fit_mode === "auto" && /^[SA]/.test(draft.id));

  const livePairings = countPairingsFor(previewPieces, draft);
  const liveMoire = isMoirePiece(draft);
  const liveTopVideo = isTopVideoPiece(draft);
  const canBuild = isBaseTop(draft) || isBottom(draft) || isShoe(draft) || isLayer(draft);

  async function commitPatch(patch: Partial<Piece>, msg = "Salvo") {
    const prevDraft = draft!;
    const updated = { ...prevDraft, ...patch };
    setDraft(updated);
    setSavingMeta(true);
    try {
      const res = await onSavePiece(piece!.id, patch);
      if (res && !res.ok) {
        setDraft(prevDraft);
        setSavedLabel("");
        return;
      }
      setSavedLabel(res?.queued ? "Salvo offline" : msg);
      setTimeout(() => setSavedLabel(""), 2200);
    } finally {
      setSavingMeta(false);
    }
  }

  async function handleFilePick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const dataUrl = await readFileAsDataUrl(file);
    setLocalSrc(dataUrl);
    setLocalHasAlpha(file.type === "image/png" || file.type === "image/webp");
    setSheetTab("edit");
    setEditingPhoto(true);
    setZoom(1);
    setRotation(0);
    setBrightness(1);
    setContrast(1);
    e.target.value = "";
  }

  async function handleRemoveBackground() {
    if (!activePhotoSrc || removingBgLabel || savingPhoto) return;
    setRemovingBgLabel("Preparando…");
    try {
      const { blob, dataUrl } = await removePhotoBackgroundClient(activePhotoSrc, (lbl) =>
        setRemovingBgLabel(lbl)
      );
      if (editingPhoto) {
        setLocalSrc(dataUrl);
        setLocalHasAlpha(true);
        setZoom(1);
        setRotation(0);
        onNotify("Fundo removido! Revise ou salve o recorte.");
      } else {
        await onUploadPhoto(piece!.id, blob, "contain");
        onNotify("Fundo removido e foto salva no catálogo!");
      }
    } catch (err) {
      onNotify("Não foi possível remover o fundo: " + String(err));
    } finally {
      setRemovingBgLabel(null);
    }
  }

  async function handleQuickRotate(delta: number) {
    if (!activePhotoSrc) return;
    if (editingPhoto) {
      setRotation((r) => r + delta);
      return;
    }
    setSavingPhoto(true);
    try {
      const blob = await renderEditedPhotoBlob(activePhotoSrc, {
        croppedAreaPixels: null,
        rotation: delta,
        brightness: 1,
        contrast: 1,
        preserveAlpha: isCutout,
      });
      await onUploadPhoto(piece!.id, blob, draft?.fit_mode);
      onNotify("Foto girada e salva!");
    } catch {
      onNotify("Não foi possível girar a foto.");
    } finally {
      setSavingPhoto(false);
    }
  }

  async function handleSaveEditedPhoto() {
    if (!activePhotoSrc) return;
    setSavingPhoto(true);
    try {
      const blob = await renderEditedPhotoBlob(activePhotoSrc, {
        croppedAreaPixels: croppedArea,
        rotation,
        brightness,
        contrast,
        preserveAlpha: isCutout,
      });
      await onUploadPhoto(piece!.id, blob, isCutout ? "contain" : draft?.fit_mode);
      setEditingPhoto(false);
      setLocalSrc(null);
      setLocalHasAlpha(false);
      onNotify("Foto atualizada na nuvem!");
    } catch (err) {
      onNotify("Erro ao processar foto: " + String(err));
    } finally {
      setSavingPhoto(false);
    }
  }

  const formLabels = ["", "1 Casa", "2 Casual", "3 Arrumado", "4 Smart", "5 Social"];

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex items-end sm:items-center justify-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="studio-card w-full max-w-4xl max-h-[92dvh] sm:max-h-[90vh] overflow-y-auto rounded-t-3xl sm:rounded-2xl pb-[max(16px,env(safe-area-inset-bottom))]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Sticky Header */}
        <div className="sticky top-0 z-10 bg-[var(--surface-1)]/95 backdrop-blur-md border-b border-[var(--line)] px-4 sm:px-5 py-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="font-mono text-xs font-bold px-2 py-0.5 rounded-md bg-[var(--surface-2)] text-[var(--ink)] shrink-0">
              {piece.id}
            </span>
            <span className="text-xs font-semibold text-[var(--ink-2)] truncate">
              {draft.cat}
            </span>
            {savedLabel && (
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--ok)] shrink-0">
                <Check className="w-3.5 h-3.5" />
                {savedLabel}
              </span>
            )}
            {savingMeta && <span className="text-xs text-[var(--ink-3)]">Salvando…</span>}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <div className="inline-flex bg-[var(--surface-2)] p-0.5 rounded-full">
              <button
                type="button"
                onClick={() => setSheetTab("view")}
                className={`px-2.5 py-1 rounded-full text-[11px] font-semibold cursor-pointer transition ${
                  sheetTab === "view"
                    ? "bg-[var(--surface-1)] text-[var(--ink)] shadow-xs"
                    : "text-[var(--ink-2)]"
                }`}
              >
                Combinar
              </button>
              <button
                type="button"
                onClick={() => setSheetTab("edit")}
                className={`px-2.5 py-1 rounded-full text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer transition ${
                  sheetTab === "edit"
                    ? "bg-[var(--surface-1)] text-[var(--ink)] shadow-xs"
                    : "text-[var(--ink-2)]"
                }`}
              >
                <SlidersHorizontal className="w-3 h-3" />
                <span>Editar</span>
              </button>
            </div>

            <button
              type="button"
              disabled={!prevId}
              onClick={() => prevId && onSelectPiece(prevId)}
              title="Peça anterior (←)"
              aria-label="Peça anterior"
              className="hidden sm:flex w-8 h-8 rounded-full border border-[var(--line)] items-center justify-center disabled:opacity-35 hover:bg-[var(--surface-2)] cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              disabled={!nextId}
              onClick={() => nextId && onSelectPiece(nextId)}
              title="Próxima peça (→)"
              aria-label="Próxima peça"
              className="hidden sm:flex w-8 h-8 rounded-full border border-[var(--line)] items-center justify-center disabled:opacity-35 hover:bg-[var(--surface-2)] cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar"
              className="w-8 h-8 rounded-full hover:bg-[var(--surface-2)] flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* VIEW & COMBINE MODE: Uncluttered Garment Hero + Instant Complement Builder */}
        {sheetTab === "view" ? (
          <div className="p-4 sm:p-6 space-y-5">
            <div className="grid grid-cols-1 md:grid-cols-[300px_minmax(0,1fr)] gap-5 items-start">
              {/* Unobstructed Studio Showcase */}
              <div
                className={`relative mx-auto w-full max-w-[270px] sm:max-w-[300px] aspect-[3/4] rounded-2xl overflow-hidden border border-[var(--line)] ${
                  isContain ? "studio-mat" : "bg-[var(--surface-2)]"
                }`}
              >
                {activePhotoSrc ? (
                  <img
                    src={activePhotoSrc}
                    alt={draft.name}
                    className={`w-full h-full ${
                      isCutout
                        ? "object-contain p-3.5 cutout-img"
                        : isContain
                          ? "object-contain p-4"
                          : "object-cover object-[center_22%]"
                    }`}
                  />
                ) : (
                  <div
                    className="w-full h-full flex flex-col items-center justify-center gap-2 text-white/90"
                    style={{ backgroundColor: draft.hex || "#8d8f92" }}
                  >
                    <span className="font-mono text-2xl font-bold">{piece.id}</span>
                    <span className="text-xs opacity-80">Sem foto ainda</span>
                  </div>
                )}

                {draft.in_laundry && (
                  <span className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded-full bg-[var(--bad)] text-white text-[10px] font-bold">
                    No cesto
                  </span>
                )}
              </div>

              {/* Clean Summary + Primary Actions + Visual Complements */}
              <div className="space-y-4">
                <div className="space-y-1.5">
                  <div className="flex items-start justify-between gap-3">
                    <h2 className="font-serif text-2xl font-semibold leading-tight text-[var(--ink)]">
                      {draft.name}
                    </h2>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          commitPatch(
                            { is_favorite: !draft.is_favorite },
                            draft.is_favorite ? "Removida" : "Favoritada"
                          )
                        }
                        aria-label={draft.is_favorite ? "Remover favorita" : "Favoritar peça"}
                        className={`w-9 h-9 rounded-full border flex items-center justify-center cursor-pointer transition ${
                          draft.is_favorite
                            ? "bg-amber-500/15 border-amber-500/40 text-amber-600 dark:text-amber-400"
                            : "border-[var(--line)] bg-[var(--surface-2)] text-[var(--ink-2)]"
                        }`}
                      >
                        <Star className={`w-4 h-4 ${draft.is_favorite ? "fill-current" : ""}`} />
                      </button>
                      {(isTop(draft) || isBottom(draft)) && (
                        <button
                          type="button"
                          onClick={() =>
                            commitPatch(
                              { in_laundry: !draft.in_laundry },
                              draft.in_laundry ? "Limpa" : "No cesto"
                            )
                          }
                          aria-label={draft.in_laundry ? "Tirar do cesto" : "Enviar para o cesto"}
                          title={draft.in_laundry ? "Tirar do cesto" : "Enviar para o cesto"}
                          className={`w-9 h-9 rounded-full border flex items-center justify-center cursor-pointer transition ${
                            draft.in_laundry
                              ? "bg-[var(--bad-soft)] border-[var(--bad)]/30 text-[var(--bad)]"
                              : "border-[var(--line)] bg-[var(--surface-2)] text-[var(--ink-2)]"
                          }`}
                        >
                          <ShoppingBag className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Single quiet metadata line */}
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[var(--ink-2)]">
                    <span className="inline-flex items-center gap-1.5">
                      <span
                        className="w-2.5 h-2.5 rounded-full border"
                        style={{ backgroundColor: draft.hex, borderColor: "var(--swatch-ring)" }}
                      />
                      <span className="capitalize">{draft.color}</span>
                    </span>
                    <span className="opacity-40">·</span>
                    <span>{formLabels[draft.form]?.replace(/^\d\s*/, "") || `Formalidade ${draft.form}`}</span>
                    <span className="opacity-40">·</span>
                    <span className="capitalize">{draft.est}</span>
                    {livePairings !== null && (
                      <>
                        <span className="opacity-40">·</span>
                        <span className="font-medium text-[var(--ok)] tabular-nums">
                          {livePairings} combinações
                        </span>
                      </>
                    )}
                    {liveMoire && (
                      <>
                        <span className="opacity-40">·</span>
                        <span className="text-[var(--warn)] font-medium">Atenção vídeo</span>
                      </>
                    )}
                  </div>

                  {(draft.personal_note || draft.obs) && (
                    <p className="text-xs text-[var(--ink-2)] bg-[var(--surface-2)]/70 rounded-xl px-3 py-2 mt-2">
                      {draft.personal_note || draft.obs}
                    </p>
                  )}
                </div>

                {/* Primary Selection-Driven Actions */}
                {canBuild && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onUseInBuilder(draft.id, isLayer(draft) && !isBaseTop(draft));
                      }}
                      className="flex-1 h-11 px-3.5 rounded-xl bg-[var(--accent)] text-[var(--accent-ink)] text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap hover:brightness-110 transition cursor-pointer"
                    >
                      <Layers className="w-4 h-4 shrink-0" />
                      <span>Montar com {draft.id}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onUseAsAnchorToday(draft.id);
                      }}
                      className="h-11 px-3.5 rounded-xl bg-[var(--surface-2)] hover:bg-[var(--surface-3)] text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer text-[var(--ink)]"
                    >
                      <Pin className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                      <span>Ver em Hoje</span>
                    </button>
                  </div>
                )}

                {/* Spacious 3-Column Visual Complements (tap to pair directly in Builder!) */}
                {matches.length > 0 && (
                  <div className="pt-2 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-bold uppercase tracking-wider text-[var(--ink-2)]">
                        Melhores complementos
                      </p>
                      <span className="text-[11px] text-[var(--ink-3)]">
                        {onPairInBuilder ? "Toque para combinar" : "Toque para ver"}
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-2.5">
                      {matches.map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => {
                            if (onPairInBuilder && canBuild) {
                              onClose();
                              onPairInBuilder(draft.id, m.id);
                            } else {
                              onSelectPiece(m.id);
                            }
                          }}
                          className="group text-left rounded-2xl overflow-hidden border border-[var(--line)] bg-[var(--surface-1)] hover:border-[var(--accent)] transition cursor-pointer"
                        >
                          <div className="aspect-[3/4] w-full overflow-hidden studio-mat">
                            {photoUrls[m.id] ? (
                              <img
                                src={photoUrls[m.id]}
                                alt={m.name}
                                className="w-full h-full object-contain p-2 cutout-img transition-transform duration-200 group-hover:scale-[1.04]"
                              />
                            ) : (
                              <div
                                className="w-full h-full flex items-center justify-center font-mono text-xs font-bold text-white"
                                style={{ backgroundColor: m.hex }}
                              >
                                {m.id}
                              </div>
                            )}
                          </div>
                          <div className="px-2 py-1.5">
                            <p className="text-[11px] font-semibold text-[var(--ink)] truncate">
                              {m.name}
                            </p>
                            <p className="font-mono text-[10px] text-[var(--ink-2)]">
                              {m.id}
                            </p>
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        ) : (
          /* EDIT & PHOTO STUDIO TAB */
          <div className="p-4 sm:p-6 grid grid-cols-1 md:grid-cols-[300px_minmax(0,1fr)] gap-6">
            {/* LEFT COLUMN: Interactive Photo Studio */}
            <div className="space-y-3">
              <div
                className={`relative aspect-[3/4] w-full max-w-[280px] mx-auto md:max-w-none rounded-2xl overflow-hidden border border-[var(--line)] ${
                  isContain && !editingPhoto ? "studio-mat" : "bg-[var(--surface-2)]"
                }`}
              >
                {editingPhoto && activePhotoSrc ? (
                  <div
                    className="absolute inset-0"
                    style={{ filter: `brightness(${brightness}) contrast(${contrast})` }}
                  >
                    <Cropper
                      image={activePhotoSrc}
                      crop={crop}
                      zoom={zoom}
                      rotation={rotation}
                      aspect={3 / 4}
                      onCropChange={setCrop}
                      onZoomChange={setZoom}
                      onCropComplete={onCropComplete}
                    />
                  </div>
                ) : activePhotoSrc ? (
                  <img
                    src={activePhotoSrc}
                    alt={draft.name}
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
                    className="w-full h-full flex flex-col items-center justify-center gap-2 text-white/90"
                    style={{ backgroundColor: draft.hex || "#8d8f92" }}
                  >
                    <span className="font-mono text-2xl font-bold">{piece.id}</span>
                    <span className="text-xs opacity-80">Sem foto ainda</span>
                  </div>
                )}
              </div>

              {/* 1-Tap Photo Studio Toolbar */}
              <div className="grid grid-cols-4 gap-1.5">
                <button
                  type="button"
                  disabled={!activePhotoSrc || savingPhoto}
                  onClick={() => handleQuickRotate(-90)}
                  className="h-9 rounded-xl bg-[var(--surface-2)] hover:bg-[var(--surface-3)] text-xs font-semibold flex items-center justify-center gap-1 disabled:opacity-40 cursor-pointer"
                  title="Girar 90° esquerda"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>90°</span>
                </button>
                <button
                  type="button"
                  disabled={!activePhotoSrc || savingPhoto}
                  onClick={() => handleQuickRotate(90)}
                  className="h-9 rounded-xl bg-[var(--surface-2)] hover:bg-[var(--surface-3)] text-xs font-semibold flex items-center justify-center gap-1 disabled:opacity-40 cursor-pointer"
                  title="Girar 90° direita"
                >
                  <RotateCw className="w-3.5 h-3.5" />
                  <span>90°</span>
                </button>
                <button
                  type="button"
                  disabled={!activePhotoSrc}
                  onClick={() => setEditingPhoto((v) => !v)}
                  className={`h-9 rounded-xl text-xs font-semibold flex items-center justify-center gap-1 disabled:opacity-40 cursor-pointer ${
                    editingPhoto
                      ? "bg-[var(--accent)] text-[var(--accent-ink)]"
                      : "bg-[var(--surface-2)] hover:bg-[var(--surface-3)]"
                  }`}
                >
                  <Crop className="w-3.5 h-3.5" />
                  <span>Ajustar</span>
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="h-9 rounded-xl bg-[var(--surface-2)] hover:bg-[var(--surface-3)] text-xs font-semibold flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Camera className="w-3.5 h-3.5" />
                  <span>Foto</span>
                </button>
              </div>

              {activePhotoSrc && (
                <button
                  type="button"
                  disabled={Boolean(removingBgLabel) || savingPhoto}
                  onClick={handleRemoveBackground}
                  className="w-full h-9 rounded-xl bg-[var(--surface-2)] hover:bg-[var(--surface-3)] text-xs font-semibold flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
                >
                  <Eraser className="w-3.5 h-3.5 text-[var(--accent)]" />
                  <span>{removingBgLabel || "Remover fundo (visual catálogo)"}</span>
                </button>
              )}

              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                onChange={handleFilePick}
                className="hidden"
              />

              {editingPhoto && activePhotoSrc && (
                <div className="p-3.5 rounded-xl bg-[var(--surface-2)] space-y-3 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-bold uppercase tracking-wider text-[var(--ink-2)]">
                      Estúdio de Foto
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setBrightness(1.14);
                        setContrast(1.06);
                      }}
                      className="inline-flex items-center gap-1 text-[var(--accent)] font-semibold cursor-pointer"
                    >
                      <Sparkles className="w-3 h-3" />
                      Auto-clarear
                    </button>
                  </div>

                  <label className="block">
                    <span className="flex justify-between text-[var(--ink-2)] mb-1">
                      <span>Zoom</span>
                      <span className="font-mono">{zoom.toFixed(2)}x</span>
                    </span>
                    <input
                      type="range"
                      min={1}
                      max={2.6}
                      step={0.05}
                      value={zoom}
                      onChange={(e) => setZoom(Number(e.target.value))}
                      className="w-full accent-[var(--accent)]"
                    />
                  </label>

                  <label className="block">
                    <span className="flex justify-between text-[var(--ink-2)] mb-1">
                      <span>Alinhar ângulo</span>
                      <span className="font-mono">{rotation}°</span>
                    </span>
                    <input
                      type="range"
                      min={-180}
                      max={180}
                      step={1}
                      value={rotation}
                      onChange={(e) => setRotation(Number(e.target.value))}
                      className="w-full accent-[var(--accent)]"
                    />
                  </label>

                  <label className="block">
                    <span className="flex justify-between text-[var(--ink-2)] mb-1">
                      <span className="inline-flex items-center gap-1">
                        <Sun className="w-3 h-3" /> Brilho
                      </span>
                      <span className="font-mono">{Math.round(brightness * 100)}%</span>
                    </span>
                    <input
                      type="range"
                      min={0.75}
                      max={1.45}
                      step={0.02}
                      value={brightness}
                      onChange={(e) => setBrightness(Number(e.target.value))}
                      className="w-full accent-[var(--accent)]"
                    />
                  </label>

                  <label className="block">
                    <span className="flex justify-between text-[var(--ink-2)] mb-1">
                      <span>Contraste</span>
                      <span className="font-mono">{Math.round(contrast * 100)}%</span>
                    </span>
                    <input
                      type="range"
                      min={0.8}
                      max={1.35}
                      step={0.02}
                      value={contrast}
                      onChange={(e) => setContrast(Number(e.target.value))}
                      className="w-full accent-[var(--accent)]"
                    />
                  </label>

                  <div className="flex gap-2 pt-1">
                    <button
                      type="button"
                      disabled={savingPhoto}
                      onClick={handleSaveEditedPhoto}
                      className="flex-1 h-9 rounded-lg bg-[var(--accent)] text-[var(--accent-ink)] font-semibold cursor-pointer disabled:opacity-60"
                    >
                      {savingPhoto ? "Salvando foto…" : "Salvar recorte"}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingPhoto(false);
                        setLocalSrc(null);
                      }}
                      className="h-9 px-3 rounded-lg bg-[var(--surface-1)] border border-[var(--line)] font-semibold cursor-pointer"
                    >
                      Cancelar
                    </button>
                  </div>
                </div>
              )}

              <div className="flex items-center justify-between text-xs bg-[var(--surface-2)] rounded-xl p-1">
                {(["auto", "cover", "contain"] as FitMode[]).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => commitPatch({ fit_mode: m }, "Enquadramento salvo")}
                    className={`flex-1 py-1.5 rounded-lg font-semibold capitalize cursor-pointer transition ${
                      draft.fit_mode === m
                        ? "bg-[var(--surface-1)] text-[var(--ink)] shadow-xs"
                        : "text-[var(--ink-2)]"
                    }`}
                  >
                    {m === "auto" ? "Auto" : m === "cover" ? "Preencher" : "Inteira"}
                  </button>
                ))}
              </div>
            </div>

            {/* RIGHT COLUMN: Tactile Classification Editor */}
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                {livePairings !== null && (
                  <span className="px-2.5 py-1 rounded-full bg-[var(--ok-soft)] text-[var(--ok)] font-semibold tabular-nums">
                    {livePairings} combinações
                  </span>
                )}
                <span
                  className={`px-2.5 py-1 rounded-full font-semibold inline-flex items-center gap-1 ${
                    liveMoire
                      ? "bg-[var(--warn-soft)] text-[var(--warn)]"
                      : liveTopVideo
                        ? "bg-[var(--ok-soft)] text-[var(--ok)]"
                        : "bg-[var(--surface-2)] text-[var(--ink-2)]"
                  }`}
                >
                  <Video className="w-3 h-3" />
                  {liveMoire ? "Risco moiré" : liveTopVideo ? "Destaque vídeo" : "Seguro vídeo"}
                </span>
                <span className="px-2.5 py-1 rounded-full bg-[var(--surface-2)] text-[var(--ink-2)] font-medium tabular-nums">
                  Usado {draft.wear_count}x
                </span>
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-[var(--ink-2)] mb-1">
                  Descrição da peça
                </label>
                <input
                  type="text"
                  value={draft.name}
                  onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                  onBlur={() => {
                    if (draft.name.trim() && draft.name !== piece.name) {
                      commitPatch({ name: draft.name.trim() });
                    }
                  }}
                  className="w-full h-10 px-3 rounded-xl bg-[var(--surface-2)] border border-[var(--line)] text-base sm:text-sm font-semibold text-[var(--ink)] focus:outline-none focus:border-[var(--accent)]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <span className="block text-[11px] font-bold uppercase tracking-wider text-[var(--ink-2)] mb-1.5">
                    Decisão
                  </span>
                  <div className="grid grid-cols-3 bg-[var(--surface-2)] p-1 rounded-xl gap-1">
                    {(["Manter", "Revisar", "Doar"] as Decision[]).map((d) => {
                      const active = draft.decisao === d;
                      const activeCls =
                        d === "Manter"
                          ? "bg-[var(--ok)] text-white"
                          : d === "Revisar"
                            ? "bg-amber-600 text-white"
                            : "bg-[var(--bad)] text-white";
                      return (
                        <button
                          key={d}
                          type="button"
                          onClick={() => commitPatch({ decisao: d })}
                          className={`py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition ${
                            active ? activeCls : "text-[var(--ink-2)] hover:text-[var(--ink)]"
                          }`}
                        >
                          {d}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <span className="block text-[11px] font-bold uppercase tracking-wider text-[var(--ink-2)] mb-1.5">
                    Estação
                  </span>
                  <div className="grid grid-cols-3 bg-[var(--surface-2)] p-1 rounded-xl gap-1">
                    {(["calor", "ano todo", "frio"] as Season[]).map((est) => (
                      <button
                        key={est}
                        type="button"
                        onClick={() => commitPatch({ est })}
                        className={`py-1.5 rounded-lg text-xs font-semibold capitalize cursor-pointer transition ${
                          draft.est === est
                            ? "bg-[var(--accent)] text-[var(--accent-ink)]"
                            : "text-[var(--ink-2)] hover:text-[var(--ink)]"
                        }`}
                      >
                        {est === "ano todo" ? "Ano todo" : est}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div>
                <span className="block text-[11px] font-bold uppercase tracking-wider text-[var(--ink-2)] mb-1.5">
                  Formalidade
                </span>
                <div className="grid grid-cols-5 bg-[var(--surface-2)] p-1 rounded-xl gap-1">
                  {[1, 2, 3, 4, 5].map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => commitPatch({ form: f })}
                      className={`py-1.5 px-1 rounded-lg text-[11px] sm:text-xs font-semibold cursor-pointer transition ${
                        draft.form === f
                          ? "bg-[var(--accent)] text-[var(--accent-ink)]"
                          : "text-[var(--ink-2)] hover:text-[var(--ink)]"
                      }`}
                    >
                      {formLabels[f]}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-[var(--ink-2)] mb-1">
                    Categoria
                  </label>
                  <select
                    value={draft.cat}
                    onChange={(e) => commitPatch({ cat: e.target.value })}
                    className="w-full h-9 px-2.5 rounded-xl bg-[var(--surface-2)] border border-[var(--line)] text-xs font-semibold"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-[var(--ink-2)] mb-1">
                    Padrão / Estampa
                  </label>
                  <select
                    value={draft.pat || "liso"}
                    onChange={(e) => commitPatch({ pat: e.target.value })}
                    className="w-full h-9 px-2.5 rounded-xl bg-[var(--surface-2)] border border-[var(--line)] text-xs font-semibold"
                  >
                    {PATTERNS.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--ink-2)]">
                    Cor &amp; Família ({draft.color || "–"} · {draft.fam || "–"})
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {COLOR_PRESETS.map((cp) => {
                    const selected = draft.color === cp.color;
                    return (
                      <button
                        key={cp.color}
                        type="button"
                        title={`${cp.label} (${cp.fam})`}
                        onClick={() =>
                          commitPatch({ color: cp.color, fam: cp.fam, hex: cp.hex })
                        }
                        className={`w-6 h-6 rounded-full border transition cursor-pointer ${
                          selected
                            ? "ring-2 ring-[var(--accent)] ring-offset-2 ring-offset-[var(--surface-1)] scale-110"
                            : "hover:scale-110"
                        }`}
                        style={{
                          backgroundColor: cp.hex,
                          borderColor: "var(--swatch-ring)",
                        }}
                      />
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                {(["auto", "top", "moire"] as VideoFlag[]).map((vf) => (
                  <button
                    key={vf}
                    type="button"
                    onClick={() => commitPatch({ video_flag: vf })}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer transition ${
                      draft.video_flag === vf
                        ? "bg-[var(--accent)] text-[var(--accent-ink)] border-[var(--accent)]"
                        : "bg-[var(--surface-2)] border-transparent text-[var(--ink-2)]"
                    }`}
                  >
                    {vf === "auto"
                      ? "Vídeo: Automático"
                      : vf === "top"
                        ? "Destaque p/ Vídeo"
                        : "Evitar em Vídeo (Moiré)"}
                  </button>
                ))}
                {isTop(draft) && (
                  <button
                    type="button"
                    onClick={() => commitPatch({ can_layer: !draft.can_layer })}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer transition ${
                      draft.can_layer
                        ? "bg-[var(--accent)] text-[var(--accent-ink)] border-[var(--accent)]"
                        : "bg-[var(--surface-2)] border-transparent text-[var(--ink-2)]"
                    }`}
                  >
                    Usar como 2ª Camada
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-[var(--ink-2)] mb-1">
                    Observação de catálogo
                  </label>
                  <input
                    type="text"
                    value={draft.obs}
                    onChange={(e) => setDraft({ ...draft, obs: e.target.value })}
                    onBlur={() => {
                      if (draft.obs !== piece.obs) commitPatch({ obs: draft.obs });
                    }}
                    placeholder="Ex.: desbotada, gola gasta…"
                    className="w-full h-9 px-3 rounded-xl bg-[var(--surface-2)] border border-[var(--line)] text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-[var(--ink-2)] mb-1">
                    Nota pessoal (caimento, bainha…)
                  </label>
                  <input
                    type="text"
                    value={draft.personal_note}
                    onChange={(e) => setDraft({ ...draft, personal_note: e.target.value })}
                    onBlur={() => {
                      if (draft.personal_note !== piece.personal_note) {
                        commitPatch({ personal_note: draft.personal_note });
                      }
                    }}
                    placeholder="Anotação rápida…"
                    className="w-full h-9 px-3 rounded-xl bg-[var(--surface-2)] border border-[var(--line)] text-xs"
                  />
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
