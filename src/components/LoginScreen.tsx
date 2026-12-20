import { useState, type FormEvent } from "react";
import { Eye, EyeOff, Lock, Mail, Shirt } from "lucide-react";
import { supabase } from "../lib/supabase";

export function LoginScreen() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setError("Preencha e-mail e senha para entrar.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const { error: err } = await supabase.auth.signInWithPassword({
        email: trimmedEmail,
        password,
      });
      if (err) {
        const msg = err.message || "";
        if (/network|fetch/i.test(msg)) {
          setError("Sem conexão com a internet. Verifique o sinal e tente novamente.");
        } else {
          setError("E-mail ou senha inválidos. Verifique e tente novamente.");
        }
      }
    } catch {
      setError("Sem conexão com a internet. Tente novamente.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-[100dvh] flex items-center justify-center px-4 py-6 sm:py-10 pb-[max(24px,env(safe-area-inset-bottom))] bg-[var(--bg)]">
      <div className="studio-card w-full max-w-md p-5 sm:p-8">
        <div className="flex items-center gap-3 mb-5">
          <div className="w-11 h-11 rounded-2xl bg-[var(--accent)] text-[var(--accent-ink)] flex items-center justify-center shrink-0">
            <Shirt className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-[var(--accent)]">
              Acesso Privado
            </p>
            <h1 className="font-serif text-2xl font-semibold leading-tight text-[var(--ink)]">
              Armário do Erik
            </h1>
          </div>
        </div>

        <p className="text-sm text-[var(--ink-2)] mb-5 leading-relaxed">
          Suas fotos, peças e histórico ficam protegidos na nuvem com sincronização entre celular, computador e TV.
        </p>

        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <div>
            <label
              htmlFor="login-email"
              className="block text-xs font-semibold uppercase tracking-wider text-[var(--ink-2)] mb-1.5"
            >
              E-mail
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-[var(--ink-3)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="login-email"
                name="email"
                type="email"
                inputMode="email"
                required
                autoComplete="email"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                enterKeyHint="next"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full min-w-0 h-12 pl-10 pr-3.5 rounded-xl bg-[var(--surface-2)] border border-[var(--line)] text-base text-[var(--ink)] focus:outline-none focus:border-[var(--accent)]"
                placeholder="seu@email.com"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="login-password"
              className="block text-xs font-semibold uppercase tracking-wider text-[var(--ink-2)] mb-1.5"
            >
              Senha
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-[var(--ink-3)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="login-password"
                name="password"
                type={showPassword ? "text" : "password"}
                required
                autoComplete="current-password"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                enterKeyHint="done"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full min-w-0 h-12 pl-10 pr-12 rounded-xl bg-[var(--surface-2)] border border-[var(--line)] text-base text-[var(--ink)] focus:outline-none focus:border-[var(--accent)]"
                placeholder="Digite sua senha"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"}
                className="absolute right-1 top-1/2 -translate-y-1/2 w-10 h-10 rounded-lg text-[var(--ink-2)] hover:text-[var(--ink)] flex items-center justify-center cursor-pointer"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="text-xs font-medium px-3.5 py-2.5 rounded-xl bg-[var(--bad-soft)] text-[var(--bad)]"
            >
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full h-12 rounded-xl bg-[var(--accent)] text-[var(--accent-ink)] font-semibold text-base flex items-center justify-center gap-2 hover:brightness-110 active:scale-[0.99] transition disabled:opacity-60 cursor-pointer"
          >
            {loading ? "Entrando…" : "Entrar no armário"}
          </button>
        </form>
      </div>
    </div>
  );
}
