"use client";
import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { registrarVoz, type ResultadoVoz } from "./acoes";
import { decodificarPacote, type ItemVoz } from "@/lib/voz";

const ROTULO_ATIV: Record<string, string> = {
  ligacao: "Ligação", ligacao_efetiva: "Ligação efetiva", whatsapp: "WhatsApp", email: "E-mail", followup: "Follow-up",
  reuniao_agendada: "Reunião agendada", reuniao_realizada: "Reunião realizada", briefing: "Briefing",
  indicacao_solicitada: "Indicação pedida", indicacao_recebida: "Indicação recebida", cliente_reativado: "Cliente reativado",
  empresa_mapeada: "Empresa mapeada", decisor_identificado: "Decisor identificado", portfolio_enviado: "Portfólio enviado",
  data_reservada: "Data reservada", evento_networking: "Evento de networking", roteiro_enviado: "Roteiro enviado",
  gravacao_realizada: "Gravação realizada", entrega_realizada: "Entrega realizada", conteudo_publicado: "Conteúdo publicado", pos_venda: "Pós-venda",
};
const dataBR = (d: string | null) => (d ? d.split("-").reverse().join("/") : "");

function resumo(it: ItemVoz): { tag: string; titulo: string; sub: string } {
  switch (it.t) {
    case "atividade": return { tag: "Atividade", titulo: `${ROTULO_ATIV[it.tipo] ?? it.tipo}${it.cliente ? ` · ${it.cliente}` : ""}`,
      sub: [it.resultado, it.proximo_passo && `Próximo: ${it.proximo_passo}${it.proximo_passo_em ? ` (${dataBR(it.proximo_passo_em)})` : ""}`, it.no_prazo === true ? "No prazo" : it.no_prazo === false ? "Atrasou" : null].filter(Boolean).join(" · ") };
    case "lead": return { tag: "Lead", titulo: [it.empresa, it.contato].filter(Boolean).join(" · ") || "Lead sem nome", sub: [it.canal, it.talento && `Talento: ${it.talento}`, it.interesse].filter(Boolean).join(" · ") };
    case "plano": return { tag: "Plano de ação", titulo: it.acao, sub: [it.responsavel, it.prazo && `até ${dataBR(it.prazo)}`, it.tema].filter(Boolean).join(" · ") };
    case "ata": return { tag: `Ata do rito ${it.rito}`, titulo: it.texto.slice(0, 120) + (it.texto.length > 120 ? "…" : ""), sub: dataBR(it.data) };
  }
}

export function RevisarVoz({ gestor }: { gestor: boolean }) {
  const [itens, setItens] = useState<ItemVoz[] | null>(null);
  const [marcados, setMarcados] = useState<boolean[]>([]);
  const [erro, setErro] = useState<string | null>(null);
  const [res, setRes] = useState<ResultadoVoz | null>(null);
  const [pendente, iniciar] = useTransition();

  useEffect(() => {
    let h = window.location.hash;
    try { if (!h.startsWith("#v=")) h = sessionStorage.getItem("voz_pendente") ?? ""; sessionStorage.removeItem("voz_pendente"); } catch {}
    const r = decodificarPacote(h);
    if (r.ok) { setItens(r.pacote.itens); setMarcados(r.pacote.itens.map((i) => i.t !== "ata" || gestor)); }
    else setErro(r.erro);
    history.replaceState(null, "", "/voz");
  }, [gestor]);

  if (res?.ok) return (
    <div className="space-y-3 rounded-2xl border border-farol-verde/40 bg-farol-verde/10 p-5">
      <p className="titulo text-xl">✓ {res.gravados} {res.gravados === 1 ? "registro salvo" : "registros salvos"}</p>
      {res.avisos.length > 0 && <ul className="list-disc pl-5 text-sm">{res.avisos.map((a, i) => <li key={i}>{a}</li>)}</ul>}
      <div className="flex gap-3 text-sm"><Link href="/hoje" className="rounded-xl bg-texto px-4 py-2 font-semibold text-white">Ir para Hoje</Link></div>
    </div>
  );
  if (erro) return <p className="rounded-2xl border border-borda bg-superficie p-5 text-sm">{erro} Grave de novo no artefato de voz e toque em <b>Enviar para o Sancho</b>.</p>;
  if (!itens) return <p className="text-sm text-suave">Lendo o registro…</p>;

  const n = marcados.filter(Boolean).length;
  return (
    <div className="space-y-3">
      <ul className="space-y-2">
        {itens.map((it, i) => {
          const r = resumo(it);
          const bloqueado = it.t === "ata" && !gestor;
          return (
            <li key={i}>
              <label className={`flex gap-3 rounded-2xl border p-4 ${marcados[i] ? "border-marca bg-superficie" : "border-borda bg-superficie/50 opacity-60"}`}>
                <input type="checkbox" className="mt-1 h-5 w-5 shrink-0" disabled={bloqueado} checked={marcados[i]} onChange={(e) => setMarcados((m) => m.map((v, j) => (j === i ? e.target.checked : v)))} />
                <span className="min-w-0">
                  <span className="text-xs font-semibold text-marca-escura">{r.tag}</span>
                  <span className="block font-semibold">{r.titulo}</span>
                  {r.sub && <span className="block text-sm text-suave">{r.sub}</span>}
                  {bloqueado && <span className="block text-xs text-farol-vermelho">Só a gestão grava a ata do rito.</span>}
                </span>
              </label>
            </li>
          );
        })}
      </ul>
      {res && !res.ok && <p className="text-sm text-farol-vermelho">{res.erro}</p>}
      <button type="button" disabled={pendente || n === 0} onClick={() => iniciar(async () => setRes(await registrarVoz(itens.filter((_, i) => marcados[i]))))}
        className="w-full rounded-xl bg-texto px-4 py-3 font-semibold text-white disabled:opacity-50">
        {pendente ? "Salvando…" : `Confirmar e salvar ${n} ${n === 1 ? "item" : "itens"}`}
      </button>
    </div>
  );
}
