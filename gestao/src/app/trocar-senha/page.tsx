"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Logo } from "@/components/Logo";
import { supabaseNavegador } from "@/lib/supabase/cliente";

export default function TrocarSenha() {
  const router = useRouter();
  const [senha, setSenha] = useState("");
  const [confirma, setConfirma] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    if (senha.length < 8) return setErro("A senha precisa de ao menos 8 caracteres.");
    if (senha !== confirma) return setErro("As senhas não conferem.");
    setEnviando(true);
    const { error } = await supabaseNavegador().auth.updateUser({ password: senha, data: { trocar_senha: false } });
    if (error) {
      setEnviando(false);
      return setErro(error.message.toLowerCase().includes("same") ? "Escolha uma senha diferente da provisória." : "Não foi possível salvar. Tente de novo.");
    }
    router.replace("/hoje");
    router.refresh();
  }

  return (
    <main className="min-h-dvh bg-texto text-white flex flex-col justify-center px-6">
      <form onSubmit={salvar} className="mx-auto w-full max-w-sm space-y-3">
        <Logo className="h-10 w-auto text-white" />
        <h1 className="titulo pt-4 text-2xl text-marca">Crie sua senha</h1>
        <p className="text-sm text-white/70">Você entrou com uma senha provisória. Escolha uma senha só sua para continuar.</p>
        <input type="password" required minLength={8} autoComplete="new-password" placeholder="Nova senha (mín. 8 caracteres)"
          value={senha} onChange={(e) => setSenha(e.target.value)}
          className="w-full rounded-xl bg-white text-texto px-4 py-3 text-base outline-none focus:ring-4 focus:ring-marca/50" />
        <input type="password" required minLength={8} autoComplete="new-password" placeholder="Repita a nova senha"
          value={confirma} onChange={(e) => setConfirma(e.target.value)}
          className="w-full rounded-xl bg-white text-texto px-4 py-3 text-base outline-none focus:ring-4 focus:ring-marca/50" />
        <button disabled={enviando} className="w-full rounded-xl bg-marca py-3 font-semibold text-texto disabled:opacity-60">
          {enviando ? "Salvando…" : "Salvar e entrar"}
        </button>
        {erro && <p className="text-sm text-farol-amarelo">{erro}</p>}
      </form>
    </main>
  );
}
