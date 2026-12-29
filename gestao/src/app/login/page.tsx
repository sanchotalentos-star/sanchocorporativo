"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { CampoSenha } from "@/components/CampoSenha";
import { Logo } from "@/components/Logo";
import { supabaseNavegador } from "@/lib/supabase/cliente";

type Modo = "entrar" | "primeiro";

export default function Login() {
  const router = useRouter();
  const [modo, setModo] = useState<Modo>("entrar");
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [semAcesso, setSemAcesso] = useState(false);
  useEffect(() => {
    setSemAcesso(new URLSearchParams(window.location.search).has("sem_acesso"));
    // registro por voz chegou sem sessão: guarda para depois do login
    try { if (window.location.hash.startsWith("#v=")) sessionStorage.setItem("voz_pendente", window.location.hash); } catch {}
    try { const e = localStorage.getItem("sancho_email"); if (e) setEmail(e); } catch { /* sem armazenamento local */ }
  }, []);

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    setErro(null);
    setEnviando(true);
    const sb = supabaseNavegador();
    const r = modo === "entrar"
      ? await sb.auth.signInWithPassword({ email, password: senha })
      // 1º acesso: só funciona para e-mails cadastrados pela gestão em `agentes` (verificado ao vincular)
      : await sb.auth.signUp({ email, password: senha });
    if (r.error) {
      setEnviando(false);
      const m = r.error.message.toLowerCase();
      setErro(
        m.includes("invalid login") ? "E-mail ou senha incorretos."
        : m.includes("already registered") ? "Este e-mail já tem acesso. Use a aba Entrar."
        : m.includes("password") ? "A senha precisa de ao menos 8 caracteres."
        : "Não foi possível entrar. Tente de novo.",
      );
      return;
    }
    const { data: agente } = await sb.rpc("vincular_agente");
    if (!agente) {
      await sb.auth.signOut();
      setEnviando(false);
      setErro("Seu e-mail ainda não está liberado. Peça acesso ao gestor.");
      return;
    }
    try { localStorage.setItem("sancho_email", email.trim().toLowerCase()); } catch { /* sem armazenamento local */ }
    let destino = "/hoje";
    try { if (sessionStorage.getItem("voz_pendente")) destino = "/voz"; } catch {}
    router.replace(destino);
    router.refresh();
  }

  return (
    <main className="min-h-dvh bg-texto text-white flex flex-col justify-center px-6">
      <div className="mx-auto w-full max-w-sm">
        <Logo className="h-12 w-auto text-white" />
        <p className="titulo mt-3 text-marca text-lg">Gestão comercial</p>

        {semAcesso && <p className="mt-6 rounded-xl bg-white/10 p-3 text-sm">Seu e-mail ainda não está liberado. Peça acesso ao gestor.</p>}

        <div className="mt-8 grid grid-cols-2 rounded-xl bg-white/10 p-1 text-sm">
          {([["entrar", "Entrar"], ["primeiro", "Primeiro acesso"]] as const).map(([m, r]) => (
            <button key={m} type="button" onClick={() => { setModo(m); setErro(null); }}
              className={`rounded-lg py-2 ${modo === m ? "bg-white text-texto font-semibold" : "text-white/70"}`}>{r}</button>
          ))}
        </div>

        <form onSubmit={enviar} className="mt-5 space-y-3" name="login" method="post" action="/login">
          <label className="block text-sm text-white/70" htmlFor="email">E-mail de trabalho</label>
          <input id="email" name="email" type="email" required autoComplete="username" inputMode="email" autoCapitalize="none" spellCheck={false} placeholder="voce@sancho.com.br"
            value={email} onChange={(e) => setEmail(e.target.value)}
            className="w-full rounded-xl bg-white text-texto px-4 py-3 text-base outline-none focus:ring-4 focus:ring-marca/50" />
          <label className="block text-sm text-white/70" htmlFor="senha">{modo === "entrar" ? "Senha" : "Crie uma senha (mín. 8 caracteres)"}</label>
          <CampoSenha id="senha" name="password" required minLength={8} autoComplete={modo === "entrar" ? "current-password" : "new-password"}
            value={senha} onChange={(e) => setSenha(e.target.value)} />
          <button disabled={enviando} className="w-full rounded-xl bg-marca py-3 font-semibold text-texto active:scale-[.98] disabled:opacity-60">
            {enviando ? "Entrando…" : modo === "entrar" ? "Entrar" : "Criar acesso"}
          </button>
          {erro && <p className="text-sm text-farol-amarelo">{erro}</p>}
          {modo === "entrar" && (
            <p className="pt-2 text-center text-xs text-white/50">
              Você continua conectado neste aparelho até tocar em Sair.<br />Esqueceu a senha? Peça ao gestor para redefinir.
            </p>
          )}
          {modo === "primeiro" && <p className="pt-2 text-center text-xs text-white/50">Funciona só para e-mails já cadastrados pela gestão.</p>}
        </form>
      </div>
    </main>
  );
}
