"use client";
import { Fragment, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { salvarIndicadores } from "@/app/(app)/metas/acoes";

type Metrica = { codigo: string; nome: string; grupo: string };
const GRUPOS: Record<string, string> = {
  atividade: "Atividades", prospeccao: "Prospecção ativa", avanco: "Avanço", proposta: "Proposta", fechamento: "Fechamento",
  relacionamento: "Relacionamento", execucao: "Execução e entregas", gestao: "Gestão do time",
};

/** Botão + painel para escolher os indicadores de um agente (semana e mês). */
export function EditorIndicadores({ rdNome, nome, metricas, semana, mes }: { rdNome: string; nome: string; metricas: Metrica[]; semana: string[]; mes: string[] }) {
  const router = useRouter();
  const [aberto, setAberto] = useState(false);
  const [sel, setSel] = useState({ semana: new Set(semana), mes: new Set(mes) });
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();
  const alternar = (p: "semana" | "mes", c: string) =>
    setSel((s) => { const n = new Set(s[p]); if (n.has(c)) n.delete(c); else n.add(c); return { ...s, [p]: n }; });

  if (!aberto) {
    return (
      <button type="button" onClick={() => setAberto(true)} className="rounded-lg border border-borda px-2.5 py-1 text-xs font-medium hover:border-marca">
        ✎ Editar indicadores
      </button>
    );
  }
  const grupos = [...new Set(metricas.map((m) => m.grupo))];
  return (
    <div className="mt-2 w-full rounded-xl border border-marca/40 bg-marca/5 p-3 text-left">
      <p className="text-sm font-semibold">Indicadores de {nome}</p>
      <p className="text-xs text-suave">Marque o que faz parte das atividades desta pessoa. Vale na tela de Metas, no Painel e na tela Hoje.</p>
      <div className="mt-3 overflow-x-auto">
        <table className="w-full text-sm">
          <thead><tr className="text-left text-xs text-suave"><th className="py-1 font-normal">Indicador</th><th className="w-20 text-center font-normal">Semana</th><th className="w-20 text-center font-normal">Mês</th></tr></thead>
          <tbody>
            {grupos.map((g) => (
              <Fragment key={g}>
                <tr><td colSpan={3} className="pt-2 text-[11px] font-semibold uppercase tracking-wide text-suave">{GRUPOS[g] ?? g}</td></tr>
                {metricas.filter((m) => m.grupo === g).map((m) => (
                  <tr key={m.codigo} className="border-t border-borda/60">
                    <td className="py-1.5">{m.nome}</td>
                    {(["semana", "mes"] as const).map((p) => (
                      <td key={p} className="text-center">
                        <input type="checkbox" aria-label={`${m.nome} (${p === "mes" ? "mês" : "semana"})`} checked={sel[p].has(m.codigo)}
                          onChange={() => alternar(p, m.codigo)} className="h-4 w-4 accent-[var(--marca)]" />
                      </td>
                    ))}
                  </tr>
                ))}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
      <div className="mt-3 flex items-center gap-2">
        <button type="button" disabled={pendente} onClick={() => iniciar(async () => {
          setErro(null);
          const r = await salvarIndicadores(rdNome, [...sel.semana], [...sel.mes]);
          if (r.ok) { setAberto(false); router.refresh(); } else setErro(r.erro ?? "Não foi possível salvar.");
        })} className="rounded-lg bg-texto px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-60">{pendente ? "Salvando…" : "Salvar indicadores"}</button>
        <button type="button" onClick={() => setAberto(false)} className="text-xs text-suave underline">Cancelar</button>
        {erro && <span className="text-xs text-farol-vermelho">{erro}</span>}
      </div>
    </div>
  );
}
