import { Download, Share2, X } from "lucide-react";

interface CardPreviewModalProps {
  card: {
    dataUrl: string;
    filename: string;
    toBlob: () => Promise<Blob | null>;
  } | null;
  onClose: () => void;
  onNotify: (msg: string) => void;
}

export function CardPreviewModal({ card, onClose, onNotify }: CardPreviewModalProps) {
  if (!card) return null;
  const canShare = typeof navigator !== "undefined" && typeof navigator.share === "function" && typeof navigator.canShare === "function";

  function handleDownload() {
    if (!card) return;
    const a = document.createElement("a");
    a.download = card.filename;
    a.href = card.dataUrl;
    a.click();
    onNotify("Card PNG baixado!");
  }

  async function handleShare() {
    if (!card) return;
    try {
      const blob = await card.toBlob();
      if (!blob) return handleDownload();
      const file = new File([blob], card.filename, { type: "image/png" });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: "Look — Armário do Erik" });
      } else {
        handleDownload();
      }
    } catch {
      // User dismissed share sheet
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="studio-card w-full max-w-lg p-5 max-h-[92vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-3">
          <span className="text-xs font-bold uppercase tracking-wider text-[var(--accent)]">
            Card Editorial Pronto
          </span>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full hover:bg-[var(--surface-2)] flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <img
          src={card.dataUrl}
          alt="Prévia do card editorial"
          className="w-full max-h-[62vh] object-contain rounded-xl border border-[var(--line)] bg-[var(--bg)] mb-4"
        />

        <div className="flex items-center justify-center gap-2.5 flex-wrap">
          {canShare && (
            <button
              type="button"
              onClick={handleShare}
              className="h-10 px-4 rounded-xl bg-[var(--accent)] text-[var(--accent-ink)] text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
            >
              <Share2 className="w-4 h-4" />
              <span>Compartilhar</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleDownload}
            className={`h-10 px-4 rounded-xl text-sm font-semibold inline-flex items-center gap-2 cursor-pointer ${
              canShare
                ? "border border-[var(--line)] bg-[var(--surface-2)] text-[var(--ink)]"
                : "bg-[var(--accent)] text-[var(--accent-ink)]"
            }`}
          >
            <Download className="w-4 h-4" />
            <span>Baixar PNG</span>
          </button>
        </div>
        <p className="text-center text-xs text-[var(--ink-2)] mt-2.5">
          No celular, toque em Compartilhar para mandar no WhatsApp ou salvar na Galeria.
        </p>
      </div>
    </div>
  );
}
