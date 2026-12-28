import { useState } from "react";
import {
  CalendarDays,
  CloudCheck,
  Download,
  FileSpreadsheet,
  HardDrive,
  KeyRound,
  Layers,
  LayoutGrid,
  LogOut,
  Moon,
  Plus,
  RefreshCw,
  Settings,
  ShoppingBag,
  Sun,
  Tag,
  Trash2,
  Tv,
  Upload,
  WifiOff,
  X,
} from "lucide-react";
import { supabase } from "../lib/supabase";
import { approveTvPairingCode } from "../lib/tvCast";
import { exportCatalogCsv, exportFullJsonBackup, exportShoesCsv } from "../lib/csvExport";
import type { Look, Piece, TabKey, UserState, WearEntry } from "../lib/types";

interface AppShellProps {
  activeTab: TabKey;
  onTabChange: (tab: TabKey) => void;
  laundryCount: number;
  piecesCount: number;
  combosCount: number;
  theme: "light" | "dark";
  isOnline: boolean;
  userEmail?: string;
  pendingSyncCount: number;
  syncingPending: boolean;
  onSyncPending: () => void;
  offlineCacheStatus: { cached: number; total: number; bytes: number; syncing: boolean };
  onResyncOfflineCache: () => void;
  onClearOfflineCache: () => void;
  onToggleTheme: () => void;
  onOpenNewPiece: () => void;
  onBatchUploadPhotos: (files: File[]) => Promise<void>;
  pieces: Piece[];
  looks: Look[];
  history: WearEntry[];
  userState: UserState;
  onNotify: (msg: string) => void;
  children: React.ReactNode;
}

const NAV_ITEMS: { key: TabKey; label: string; short: string; icon: typeof Sun }[] = [
  { key: "hoje", label: "Hoje", short: "Hoje", icon: Sun },
  { key: "montar", label: "Montador", short: "Montar", icon: Layers },
  { key: "semana", label: "Semana & Mala", short: "Semana", icon: CalendarDays },
  { key: "cesto", label: "Cesto & Uso", short: "Cesto", icon: ShoppingBag },
  { key: "acervo", label: "Acervo", short: "Acervo", icon: LayoutGrid },
  { key: "compras", label: "Compras", short: "Loja", icon: Tag },
];

export function AppShell({
  activeTab,
  onTabChange,
  laundryCount,
  piecesCount,
  combosCount,
  theme,
  isOnline,
  userEmail,
  pendingSyncCount,
  syncingPending,
  onSyncPending,
  offlineCacheStatus,
  onResyncOfflineCache,
  onClearOfflineCache,
  onToggleTheme,
  onOpenNewPiece,
  onBatchUploadPhotos,
  pieces,
  looks,
  history,
  userState,
  onNotify,
  children,
}: AppShellProps) {
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [newPassword, setNewPassword] = useState("");
  const [savingPw, setSavingPw] = useState(false);
  const [tvCode, setTvCode] = useState("");
  const [pairingTv, setPairingTv] = useState(false);
  const [tvFeedback, setTvFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [uploadingBatch, setUploadingBatch] = useState(false);

  async function handlePairTv() {
    if (!isOnline) {
      setTvFeedback({ ok: false, text: "Conecte à internet para parear a TV." });
      return;
    }
    setPairingTv(true);
    setTvFeedback(null);
    const res = await approveTvPairingCode(tvCode);
    setPairingTv(false);
    if (!res.ok) {
      const errMsg = res.error || "Não foi possível conectar a TV.";
      setTvFeedback({ ok: false, text: errMsg });
      onNotify(errMsg);
      return;
    }
    setTvCode("");
    const okMsg = "TV Samsung conectada! O armário já está abrindo na tela.";
    setTvFeedback({ ok: true, text: okMsg });
    onNotify(okMsg);
  }

  async function handleChangePassword() {
    if (newPassword.trim().length < 6) {
      onNotify("A senha precisa ter pelo menos 6 caracteres.");
      return;
    }
    setSavingPw(true);
    const { error } = await supabase.auth.updateUser({ password: newPassword.trim() });
    setSavingPw(false);
    if (error) {
      onNotify("Erro ao atualizar senha: " + error.message);
    } else {
      setNewPassword("");
      onNotify("Senha atualizada com sucesso!");
    }
  }

  return (
    <div className="min-h-screen flex flex-col">
      {/* Sticky Topbar */}
      <header className="sticky top-0 z-40 bg-[var(--surface-1)]/92 backdrop-blur-md border-b border-[var(--line)]">
        <div className="max-w-7xl mx-auto px-3.5 sm:px-6">
          <div className="flex items-center justify-between gap-2 py-2 sm:py-3">
            <div className="flex items-center gap-2 min-w-0">
              <div className="min-w-0">
                <div className="hidden sm:flex items-center gap-2 whitespace-nowrap">
                  <span className="text-[10px] font-bold uppercase tracking-[0.12em] text-[var(--accent)]">
                    Pelotas
                  </span>
                  {isOnline ? (
                    <span className="inline-flex items-center gap-1 text-[10px] font-medium text-[var(--ok)]">
                      <CloudCheck className="w-3 h-3" />
                      {offlineCacheStatus.syncing ? "Sincronizando…" : "Nuvem"}
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-[var(--warn)]">
                      <WifiOff className="w-3 h-3" />
                      Offline
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <h1 className="font-serif text-[19px] sm:text-2xl font-semibold leading-none text-[var(--ink)] whitespace-nowrap">
                    Armário do Erik
                  </h1>
                  {/* Mobile-only minimal connection/sync indicator */}
                  <span className="sm:hidden inline-flex items-center">
                    {!isOnline ? (
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-[var(--warn-soft)] text-[var(--warn)] text-[10px] font-bold">
                        <WifiOff className="w-2.5 h-2.5" />
                        Offline
                      </span>
                    ) : pendingSyncCount > 0 ? (
                      <span className="px-1.5 py-0.5 rounded-full bg-[var(--warn-soft)] text-[var(--warn)] text-[10px] font-bold tabular-nums">
                        {pendingSyncCount} pend.
                      </span>
                    ) : (
                      <span
                        title={offlineCacheStatus.syncing ? "Sincronizando fotos…" : "Conectado na nuvem"}
                        className={`w-2 h-2 rounded-full ${
                          offlineCacheStatus.syncing ? "bg-[var(--accent)] animate-pulse" : "bg-[var(--ok)]"
                        }`}
                      />
                    )}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2">
              <div className="hidden lg:flex items-center gap-2 text-xs text-[var(--ink-2)] bg-[var(--surface-2)] px-3 py-1.5 rounded-full tabular-nums">
                <span>
                  <strong className="text-[var(--ink)]">{piecesCount}</strong> peças
                </span>
                <span className="opacity-40">·</span>
                <span>
                  <strong className="text-[var(--ink)]">
                    {combosCount.toLocaleString("pt-BR")}
                  </strong>{" "}
                  combinações
                </span>
              </div>

              <button
                type="button"
                onClick={onOpenNewPiece}
                aria-label="Adicionar nova peça"
                className="w-9 h-9 sm:w-auto sm:px-3.5 rounded-full bg-[var(--accent)] text-[var(--accent-ink)] text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 hover:brightness-110 transition cursor-pointer"
              >
                <Plus className="w-4 h-4 shrink-0" />
                <span className="hidden sm:inline">Nova peça</span>
              </button>

              <button
                type="button"
                onClick={onToggleTheme}
                aria-label="Alternar tema"
                className="w-9 h-9 rounded-full border border-[var(--line)] bg-[var(--surface-1)] text-[var(--ink)] flex items-center justify-center hover:bg-[var(--surface-2)] transition cursor-pointer"
              >
                {theme === "dark" ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>

              <button
                type="button"
                onClick={() => setSettingsOpen(true)}
                aria-label="Dados, TV e Conta"
                className="relative w-9 h-9 sm:w-auto sm:px-3 rounded-full border border-[var(--line)] bg-[var(--surface-1)] text-[var(--ink)] text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-[var(--surface-2)] transition cursor-pointer"
              >
                <Settings className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                <span className="hidden sm:inline">Dados &amp; Conta</span>
                {pendingSyncCount > 0 && (
                  <span className="sm:hidden absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-[var(--warn)] ring-2 ring-[var(--surface-1)]" />
                )}
              </button>
            </div>
          </div>

          {/* Desktop Navigation Tabs */}
          <nav className="hidden md:flex items-center gap-1 -mb-px overflow-x-auto no-scrollbar">
            {NAV_ITEMS.map(({ key, label, icon: Icon }) => {
              const active = activeTab === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => onTabChange(key)}
                  className={`px-3.5 py-2.5 text-sm font-semibold border-b-2 inline-flex items-center gap-2 whitespace-nowrap transition cursor-pointer ${
                    active
                      ? "border-[var(--accent)] text-[var(--accent)]"
                      : "border-transparent text-[var(--ink-2)] hover:text-[var(--ink)]"
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{label}</span>
                  {key === "cesto" && laundryCount > 0 && (
                    <span className="px-1.5 py-0.5 text-[11px] font-bold rounded-full bg-[var(--wine)] text-white tabular-nums">
                      {laundryCount}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-3.5 sm:px-6 pt-3 sm:pt-6 pb-24 md:pb-12">
        {children}
      </main>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Navegação mobile"
        className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-[var(--surface-1)]/95 backdrop-blur-md border-t border-[var(--line)] grid grid-cols-6 px-1.5 pt-1.5 pb-[max(8px,env(safe-area-inset-bottom))]"
      >
        {NAV_ITEMS.map(({ key, short, icon: Icon }) => {
          const active = activeTab === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => onTabChange(key)}
              className={`relative flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-xl text-[10px] font-semibold transition cursor-pointer ${
                active
                  ? "text-[var(--accent)] bg-[var(--accent-soft)]"
                  : "text-[var(--ink-2)]"
              }`}
            >
              <Icon className={`w-[18px] h-[18px] ${active ? "stroke-[2.2]" : ""}`} />
              <span className="leading-none">{short}</span>
              {key === "cesto" && laundryCount > 0 && (
                <span className="absolute top-0.5 right-2 min-w-[15px] h-[15px] px-1 rounded-full bg-[var(--wine)] text-white text-[9px] font-bold flex items-center justify-center tabular-nums">
                  {laundryCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Account & Export Drawer Modal */}
      {settingsOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setSettingsOpen(false)}
        >
          <div
            className="studio-card w-full sm:max-w-md max-h-[90dvh] overflow-y-auto rounded-b-none sm:rounded-b-2xl rounded-t-3xl sm:rounded-t-2xl p-5 sm:p-6 pb-[max(20px,env(safe-area-inset-bottom))] space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="font-serif text-xl font-semibold">Dados &amp; Conta</h2>
              <button
                type="button"
                aria-label="Fechar Dados e Conta"
                onClick={() => setSettingsOpen(false)}
                className="w-9 h-9 rounded-full hover:bg-[var(--surface-2)] flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="rounded-2xl bg-[var(--surface-2)]/70 border border-[var(--line)] p-4 space-y-2.5">
              <p className="text-xs font-bold uppercase tracking-wider text-[var(--accent)] inline-flex items-center gap-1.5">
                <Tv className="w-3.5 h-3.5" />
                <span>Conectar TV Samsung</span>
              </p>
              <p className="text-xs text-[var(--ink-2)] leading-relaxed">
                Abra <strong>Armário do Erik</strong> na TV e digite o código de 6 dígitos para parear uma única vez.
              </p>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9 ]*"
                  autoComplete="one-time-code"
                  enterKeyHint="go"
                  maxLength={7}
                  value={tvCode}
                  onChange={(e) => {
                    const digits = e.target.value.replace(/\D/g, "").slice(0, 6);
                    setTvCode(digits.length > 3 ? `${digits.slice(0, 3)} ${digits.slice(3)}` : digits);
                    if (tvFeedback) setTvFeedback(null);
                  }}
                  placeholder="000 000"
                  aria-label="Código de 6 dígitos da TV Samsung"
                  className="w-full min-w-0 sm:flex-1 h-12 px-3.5 rounded-xl bg-[var(--surface-1)] border border-[var(--line)] font-mono text-lg font-bold tracking-[0.22em] text-center focus:outline-none focus:border-[var(--accent)]"
                />
                <button
                  type="button"
                  disabled={!isOnline || pairingTv || tvCode.replace(/\D/g, "").length !== 6}
                  onClick={handlePairTv}
                  className="w-full sm:w-auto shrink-0 h-11 sm:h-12 px-5 rounded-xl bg-[var(--accent)] text-[var(--accent-ink)] text-sm font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Tv className="w-4 h-4" />
                  <span>{pairingTv ? "Conectando…" : "Conectar TV"}</span>
                </button>
              </div>
              {tvFeedback && (
                <p
                  role="status"
                  className={`text-xs font-medium px-3 py-2 rounded-xl ${
                    tvFeedback.ok
                      ? "bg-[var(--ok-soft)] text-[var(--ok)]"
                      : "bg-[var(--bad-soft)] text-[var(--bad)]"
                  }`}
                >
                  {tvFeedback.text}
                </p>
              )}
            </div>

            <div className="space-y-2">
              <p className="text-xs font-bold uppercase tracking-wider text-[var(--ink-2)]">
                Exportar para sua pasta do Drive (Formatos abertos)
              </p>
              <div className="grid grid-cols-1 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    exportCatalogCsv(pieces);
                    onNotify("catalogo.csv exportado!");
                  }}
                  className="h-10 px-3.5 rounded-xl bg-[var(--surface-2)] hover:bg-[var(--surface-3)] text-sm font-semibold flex items-center gap-2.5 cursor-pointer"
                >
                  <FileSpreadsheet className="w-4 h-4 text-[var(--accent)]" />
                  <span>Baixar catalogo.csv (Roupas)</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    exportShoesCsv(pieces);
                    onNotify("calcados.csv exportado!");
                  }}
                  className="h-10 px-3.5 rounded-xl bg-[var(--surface-2)] hover:bg-[var(--surface-3)] text-sm font-semibold flex items-center gap-2.5 cursor-pointer"
                >
                  <FileSpreadsheet className="w-4 h-4 text-[var(--accent)]" />
                  <span>Baixar calcados.csv (Calçados)</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    exportFullJsonBackup(pieces, looks, history, userState);
                    onNotify("Backup JSON completo baixado!");
                  }}
                  className="h-10 px-3.5 rounded-xl bg-[var(--surface-2)] hover:bg-[var(--surface-3)] text-sm font-semibold flex items-center gap-2.5 cursor-pointer"
                >
                  <Download className="w-4 h-4 text-[var(--accent)]" />
                  <span>Baixar Backup Completo (.json)</span>
                </button>
                <label className="h-10 px-3.5 rounded-xl bg-[var(--surface-2)] hover:bg-[var(--surface-3)] text-sm font-semibold flex items-center gap-2.5 cursor-pointer">
                  <Upload className="w-4 h-4 text-[var(--accent)]" />
                  <span>
                    {uploadingBatch ? "Enviando fotos…" : "Importar fotos em lote (por ID, ex.: C54.webp)"}
                  </span>
                  <input
                    type="file"
                    multiple
                    accept="image/webp,image/png,image/jpeg,.webp,.png,.jpg,.jpeg"
                    disabled={uploadingBatch || !isOnline}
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
              </div>
            </div>

            <div className="pt-4 border-t border-[var(--line)] space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-bold uppercase tracking-wider text-[var(--ink-2)] inline-flex items-center gap-1.5">
                  <CloudCheck className="w-3.5 h-3.5 text-[var(--accent)]" />
                  <span>Sincronização offline</span>
                </p>
                <span
                  className={`text-xs font-mono font-semibold tabular-nums ${
                    pendingSyncCount > 0 ? "text-[var(--warn)]" : "text-[var(--ok)]"
                  }`}
                >
                  {pendingSyncCount === 0
                    ? "0 pendentes"
                    : pendingSyncCount === 1
                      ? "1 pendente"
                      : `${pendingSyncCount} pendentes`}
                </span>
              </div>
              <p className="text-xs text-[var(--ink-2)]">
                {pendingSyncCount > 0
                  ? "Há alterações salvas no aparelho aguardando envio para a nuvem."
                  : "Todas as suas alterações estão sincronizadas com a nuvem."}
              </p>
              {pendingSyncCount > 0 && (
                <button
                  type="button"
                  disabled={!isOnline || syncingPending}
                  onClick={onSyncPending}
                  className="w-full h-9 px-3 rounded-xl bg-[var(--accent)] text-[var(--accent-ink)] text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${syncingPending ? "animate-spin" : ""}`} />
                  <span>{syncingPending ? "Enviando…" : "Sincronizar agora"}</span>
                </button>
              )}
            </div>

            <div className="pt-4 border-t border-[var(--line)] space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-bold uppercase tracking-wider text-[var(--ink-2)] inline-flex items-center gap-1.5">
                  <HardDrive className="w-3.5 h-3.5 text-[var(--accent)]" />
                  <span>Cache offline de fotos</span>
                </p>
                <span className="text-xs font-mono text-[var(--ink-2)] tabular-nums">
                  {offlineCacheStatus.cached}/{offlineCacheStatus.total} ·{" "}
                  {(offlineCacheStatus.bytes / (1024 * 1024)).toFixed(1)} MB
                </span>
              </div>
              <p className="text-xs text-[var(--ink-2)]">
                Suas fotos ficam salvas no aparelho para abrir instantaneamente mesmo sem sinal no hospital ou avião.
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={!isOnline || offlineCacheStatus.syncing}
                  onClick={onResyncOfflineCache}
                  className="flex-1 h-9 px-3 rounded-xl bg-[var(--surface-2)] hover:bg-[var(--surface-3)] text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${offlineCacheStatus.syncing ? "animate-spin" : ""}`} />
                  <span>{offlineCacheStatus.syncing ? "Baixando…" : "Atualizar cache"}</span>
                </button>
                <button
                  type="button"
                  onClick={onClearOfflineCache}
                  className="h-9 px-3 rounded-xl bg-[var(--surface-2)] hover:bg-[var(--bad-soft)] hover:text-[var(--bad)] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Limpar</span>
                </button>
              </div>
            </div>

            <div className="pt-4 border-t border-[var(--line)] space-y-2">
              <p className="text-xs font-bold uppercase tracking-wider text-[var(--ink-2)]">
                Alterar senha de acesso
              </p>
              <div className="flex flex-col sm:flex-row gap-2">
                <div className="relative flex-1 min-w-0">
                  <KeyRound className="w-4 h-4 text-[var(--ink-3)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="password"
                    autoComplete="new-password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Nova senha (mín. 6 caracteres)"
                    className="w-full min-w-0 h-11 pl-9 pr-3 rounded-xl bg-[var(--surface-2)] border border-[var(--line)] text-base sm:text-sm"
                  />
                </div>
                <button
                  type="button"
                  disabled={savingPw}
                  onClick={handleChangePassword}
                  className="w-full sm:w-auto shrink-0 h-11 px-4 rounded-xl bg-[var(--accent)] text-[var(--accent-ink)] text-sm font-semibold cursor-pointer disabled:opacity-60"
                >
                  {savingPw ? "Salvando…" : "Atualizar"}
                </button>
              </div>
            </div>

            <div className="pt-4 border-t border-[var(--line)] flex justify-between items-center">
              <span className="text-xs text-[var(--ink-2)] truncate">
                {userEmail || "Conta conectada"}
              </span>
              <button
                type="button"
                onClick={() => supabase.auth.signOut()}
                className="h-9 px-3 rounded-xl bg-[var(--bad-soft)] text-[var(--bad)] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sair</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
