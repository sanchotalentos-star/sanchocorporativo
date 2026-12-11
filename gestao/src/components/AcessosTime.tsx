"use client";
import { useState, useTransition } from "react";
import { redefinirSenha } from "@/app/(app)/mais/acoes";

type Agente = { id: string; nome: string; email: string | null; temAcesso: boolean };

export function AcessosTime({ agentes }: { agentes: Agente[] }) {
  const [senhas, setSenhas] = useState<Record<string, string>>({});
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();
  return (
    <section className="rounded-2xl bg-superficie border border-borda p-4">
      <h2 className="titulo text-lg">Acessos do time</h2>
      <p className="text-xs text-suave">Quem ainda não tem acesso entra em &quot;Primeiro acesso&quot; na tela de login, com o e-mail cadastrado.</p>
      <ul className="mt-3 divide-y divide-borda">
        {agentes.map((a) => (
          <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
            <span>
              <b>{a.nome}</b>
              <span className="block text-xs text-suave">{a.email ?? "sem e-mail cadastrado"} · {a.temAcesso ? "com acesso" : "ainda sem acesso"}</span>
            </span>
            {senhas[a.id] ? (
              <span className="rounded-lg bg-marca/15 px-2 py-1 text-xs">Senha provisória: <b className="font-mono select-all">{senhas[a.id]}</b></span>
            ) : a.temAcesso ? (
              <button disabled={pendente} onClick={() => iniciar(async () => {
                const r = await redefinirSenha(a.id);
                if (r.ok) setSenhas((s) => ({ ...s, [a.id]: r.senha })); else setErro(r.erro);
              })} className="rounded-lg border border-borda px-3 py-1.5 text-xs font-medium disabled:opacity-60">Redefinir senha</button>
            ) : null}
          </li>
        ))}
      </ul>
      {erro && <p className="mt-2 text-xs text-farol-vermelho">{erro}</p>}
      {Object.keys(senhas).length > 0 && <p className="mt-2 text-xs text-suave">Envie a senha provisória à pessoa; ela será obrigada a trocar no próximo login.</p>}
    </section>
  );
}
