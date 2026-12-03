"use client";
import { useState, useTransition } from "react";
import { sincronizarAgora } from "@/app/(app)/painel/acoes";

export function BotaoSincronizar({ ultima }: { ultima: string }) {
  const [msg, setMsg] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();
  return (
    <div className="text-right">
      <button onClick={() => iniciar(async () => setMsg((await sincronizarAgora()).mensagem))} disabled={pendente}
        className="rounded-xl border border-borda bg-superficie px-3 py-1.5 text-sm font-medium active:scale-95 disabled:opacity-60">
        {pendente ? "Atualizando…" : "↻ Atualizar do RD"}
      </button>
      <p className="mt-1 text-xs text-suave">{msg ?? `Última sincronização: ${ultima}`}</p>
    </div>
  );
}
