"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { marcarRecebido } from "@/app/(app)/receita/acoes";

export function MarcarRecebido({ oportunidadeId, saldo }: { oportunidadeId: string; saldo: number }) {
  const router = useRouter();
  const hoje = new Date(Date.now() - 3 * 3600000).toISOString().slice(0, 10);
  const [aberto, setAberto] = useState(false);
  const [valor, setValor] = useState(String(saldo));
  const [data, setData] = useState(hoje);
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();
  if (!aberto) return <button type="button" onClick={() => setAberto(true)} className="rounded-lg bg-texto px-3 py-1.5 text-xs font-semibold text-white">Marcar recebido</button>;
  return (
    <div className="mt-2 flex flex-wrap items-end gap-2 text-xs">
      <label>Valor (R$)<input inputMode="decimal" value={valor} onChange={(e) => setValor(e.target.value)} className="mt-0.5 block w-28 rounded-lg border border-borda px-2 py-1.5 tabular-nums" /></label>
      <label>Recebido em<input type="date" value={data} onChange={(e) => setData(e.target.value)} className="mt-0.5 block rounded-lg border border-borda px-2 py-1.5" /></label>
      <button type="button" disabled={pendente} onClick={() => iniciar(async () => {
        setErro(null);
        const r = await marcarRecebido(oportunidadeId, Number(valor.replace(/\./g, "").replace(",", ".")), data);
        if (r.ok) { setAberto(false); router.refresh(); } else setErro(r.erro ?? "Erro.");
      })} className="rounded-lg bg-farol-verde px-3 py-1.5 font-semibold text-white disabled:opacity-60">Confirmar</button>
      <button type="button" onClick={() => setAberto(false)} className="text-suave underline">Cancelar</button>
      {erro && <span className="text-farol-vermelho">{erro}</span>}
    </div>
  );
}
