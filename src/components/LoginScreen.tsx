import { useState, type FormEvent } from "react";
import { Lock, Mail, Shirt } from "lucide-react";
import { supabase } from "../lib/supabase";

export function LoginScreen() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    const { error: err } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    if (err) {
      setError("E-mail ou senha inválidos. Verifique e tente novamente.");
    }
    setLoading(false);
  }

  return (
    <div className="min-h-screen flex items-center justify-center px-4 py-10 bg-[var(--bg)]">
      <div className="studio-card w-full max-w-md p-7 sm:p-9">
        <div className="flex items-center gap-3 mb-6">
          <div className="w-11 h-11 rounded-2xl bg-[var(--accent)] text-[var(--accent-ink)] flex items-center justify-center shrink-0">
            <Shirt className="w-5 h-5" />
          </div>
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-[var(--accent)]">
              Acesso Privado
            </p>
            <h1 className="font-serif text-2xl font-semibold leading-tight text-[var(--ink)]">
              Armário do Erik
            </h1>
          </div>
        </div>

        <p className="text-sm text-[var(--ink-2)] mb-6">
          Suas fotos, peças e histórico ficam protegidos na nuvem com sincronização entre celular e computador.
        </p>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--ink-2)] mb-1.5">
              E-mail
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-[var(--ink-3)] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="email"
                required
                autoComplete="email"
                autoFocus
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full h-11 pl-10 pr-3.5 rounded-xl bg-[var(--surface-2)] border border-[var(--line)] text-sm text-[var(--ink)] focus:outline-none focus:border-[var(--accent)]"
                placeholder="seu@email.com"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--ink-2)] mb-1.5">
              Senha
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-[var(--ink-3)] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full h-11 pl-10 pr-3.5 rounded-xl bg-[var(--surface-2)] border border-[var(--line)] text-sm text-[var(--ink)] focus:outline-none focus:border-[var(--accent)]"
                placeholder="Digite sua senha"
              />
            </div>
          </div>

          {error && (
            <div className="text-xs font-medium px-3 py-2.5 rounded-xl bg-[var(--bad-soft)] text-[var(--bad)]">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full h-11 rounded-xl bg-[var(--accent)] text-[var(--accent-ink)] font-semibold text-sm flex items-center justify-center gap-2 hover:brightness-110 active:scale-[0.99] transition disabled:opacity-60 cursor-pointer"
          >
            {loading ? "Entrando…" : "Entrar no armário"}
          </button>
        </form>
      </div>
    </div>
  );
}
