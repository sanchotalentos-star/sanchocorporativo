"use client";
import { useEffect, useState } from "react";
import { Logo } from "@/components/Logo";
import { supabaseNavegador } from "@/lib/supabase/cliente";

export default function Login() {
  const [email, setEmail] = useState("");
  const [estado, setEstado] = useState<"livre" | "enviando" | "enviado" | "erro">("livre");
  const [semAcesso, setSemAcesso] = useState(false);
  useEffect(() => setSemAcesso(new URLSearchParams(window.location.search).has("sem_acesso")), []);

  async function entrar(e: React.FormEvent) {
    e.preventDefault();
    setEstado("enviando");
    const { error } = await supabaseNavegador().auth.signInWithOtp({
      email,
      // cria a conta no 1º acesso; o acesso aos dados depende de estar cadastrado em `agentes`
      options: { emailRedirectTo: `${location.origin}/auth/callback`, shouldCreateUser: true },
    });
    setEstado(error ? "erro" : "enviado");
  }

  async function google() {
    await supabaseNavegador().auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${location.origin}/auth/callback` },
    });
  }

  return (
    <main className="min-h-dvh bg-texto text-white flex flex-col justify-center px-6">
      <div className="mx-auto w-full max-w-sm">
        <Logo className="h-12 w-auto text-white" />
        <p className="titulo mt-3 text-marca text-lg">Gestão comercial</p>

        {semAcesso && estado === "livre" && (
          <p className="mt-6 rounded-xl bg-white/10 p-3 text-sm">Seu e-mail ainda não está liberado. Peça acesso ao gestor.</p>
        )}
        {estado === "enviado" ? (
          <p className="mt-10 rounded-xl bg-white/10 p-4">
            Enviamos um link de acesso para <b>{email}</b>. Abra o e-mail neste aparelho.
          </p>
        ) : (
          <form onSubmit={entrar} className="mt-10 space-y-3">
            <label className="block text-sm text-white/70" htmlFor="email">E-mail de trabalho</label>
            <input
              id="email" type="email" required autoComplete="email" inputMode="email"
              placeholder="voce@sancho.com.br" value={email} onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-xl bg-white text-texto px-4 py-3 text-base outline-none focus:ring-4 focus:ring-marca/50"
            />
            <button disabled={estado === "enviando"} className="w-full rounded-xl bg-marca py-3 font-semibold text-texto active:scale-[.98] disabled:opacity-60">
              {estado === "enviando" ? "Enviando…" : "Receber link de acesso"}
            </button>
            {estado === "erro" && <p className="text-sm text-farol-vermelho">Não foi possível enviar. Confira se o e-mail está cadastrado.</p>}
            {process.env.NEXT_PUBLIC_LOGIN_GOOGLE === "1" && (
              <>
                <div className="py-2 text-center text-xs text-white/50">ou</div>
                <button type="button" onClick={google} className="w-full rounded-xl border border-white/30 py-3 font-medium">
                  Entrar com Google
                </button>
              </>
            )}
          </form>
        )}
      </div>
    </main>
  );
}
