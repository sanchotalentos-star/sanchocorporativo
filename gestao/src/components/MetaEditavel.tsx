"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { salvarMeta } from "@/app/(app)/painel/acoes";
import { BarraMeta } from "./BarraMeta";
import type { LinhaMeta } from "@/lib/metas";

/** Barra de meta com edição rápida (lápis) para a gestão: base, desafio e superação. */
export function MetaEditavel({ m, periodo, inicio, editavel = true }: { m: LinhaMeta; periodo: "semana" | "mes"; inicio: string; editavel?: boolean }) {
  const router = useRouter();
  const [editando, setEditando] = useState(false);
  const [v, setV] = useState({ base: String(m.base), desafio: String(m.desafio ?? ""), superacao: String(m.superacao ?? "") });
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();
  const num = (s: string) => (s.trim() === "" ? null : Number(s.replace(/\./g, "").replace(",", ".")));

  function salvar() {
    setErro(null);
    iniciar(async () => {
      const r = await salvarMeta({ agenteId: m.agenteId, metrica: m.metrica, periodo, inicio, base: num(v.base), desafio: num(v.desafio), superacao: num(v.superacao) });
      if (r.ok) { setEditando(false); router.refresh(); } else setErro(r.erro ?? "Não foi possível salvar.");
    });
  }

  return (
    <div className="group relative">
      <BarraMeta m={m} />
      {!editando ? (
        editavel && <button onClick={() => setEditando(true)} aria-label={`Editar meta: ${m.nome}`}
          className="absolute -top-1 right-0 translate-x-full pl-1 text-suave opacity-60 hover:opacity-100 md:opacity-0 md:group-hover:opacity-100">✎</button>
      ) : (
        <div className="mt-2 rounded-xl border border-marca/40 bg-marca/5 p-2 text-texto">
          <div className="grid grid-cols-3 gap-2">
            {(["base", "desafio", "superacao"] as const).map((k) => (
              <label key={k} className="text-[11px] text-suave">
                {k === "superacao" ? "Superação" : k[0].toUpperCase() + k.slice(1)}
                <input inputMode="decimal" value={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.value })}
                  className="mt-0.5 w-full rounded-lg border border-borda bg-superficie px-2 py-1.5 text-sm text-texto tabular-nums outline-none focus:border-marca" />
              </label>
            ))}
          </div>
          <div className="mt-2 flex items-center gap-2">
            <button onClick={salvar} disabled={pendente} className="rounded-lg bg-texto px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-60">{pendente ? "Salvando…" : "Salvar"}</button>
            <button onClick={() => { setEditando(false); setErro(null); }} className="text-xs text-suave underline">Cancelar</button>
            {erro && <span className="text-xs text-farol-vermelho">{erro}</span>}
          </div>
        </div>
      )}
    </div>
  );
}
