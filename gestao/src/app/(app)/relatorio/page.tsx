import Link from "next/link";
import { redirect } from "next/navigation";
import { CopiarTexto } from "@/components/CopiarTexto";
import { brl } from "@/lib/farol";
import { carregarMetas } from "@/lib/metas";
import { dataBR, fimMes, fimSemana, hojeISO, inicioMes, inicioSemana, somarDias } from "@/lib/periodo";
import { carregarReceita, linkRD, MOTIVO, NOME_VERTICAL } from "@/lib/receita";
import { agenteAtual, ehSupervisao, supabaseServidor } from "@/lib/supabase/server";

/** Agente CEO: relatório semanal com faturamento, margem, oportunidades, riscos, gargalos e decisões pendentes. */
export default async function Relatorio({ searchParams }: { searchParams: Promise<{ semana?: string }> }) {
  const sp = await searchParams;
  const eu = (await agenteAtual())!;
  if (!ehSupervisao(eu.papel)) redirect("/hoje");
  const hoje = hojeISO();
  const ini = inicioSemana(sp.semana && /^\d{4}-\d{2}-\d{2}$/.test(sp.semana) ? sp.semana : hoje);
  const fim = fimSemana(ini);
  const iMes = inicioMes(fim), fMes = fimMes(fim);
  const sb = await supabaseServidor();

  const [rs, rm, semanaMetas, mesMetas, { data: metaCol }, { data: com }, { data: novas }, { data: planos }] = await Promise.all([
    carregarReceita(sb, ini, fim),
    carregarReceita(sb, iMes, fMes),
    carregarMetas(sb, "semana", fim < hoje ? fim : hoje),
    carregarMetas(sb, "mes", fim < hoje ? fim : hoje),
    sb.from("metas").select("valor_base").is("agente_id", null).eq("metrica", "faturamento").eq("periodo", "mes").eq("inicio", iMes).maybeSingle(),
    sb.from("vw_comissoes").select("margem_sancho, comissao, tipo_venda").gte("fechada_em", iMes).lte("fechada_em", fMes + "T23:59:59"),
    sb.from("oportunidades").select("valor").gte("criada_rd_em", ini).lte("criada_rd_em", fim + "T23:59:59"),
    sb.from("planos_acao").select("acao, prazo, status, agentes(nome)").in("status", ["aberto", "em_andamento"]).order("prazo"),
  ]);
  const { data: agentes } = await sb.from("agentes").select("id, nome");
  const nomeAg = new Map((agentes ?? []).map((a) => [a.id, a.nome.split(" ")[0]]));

  const metaMes = metaCol ? Number(metaCol.valor_base) : null;
  const margem = (com ?? []).reduce((s, c) => s + Number(c.margem_sancho), 0);
  const comissoes = (com ?? []).reduce((s, c) => s + Number(c.comissao ?? 0), 0);
  const pendentesComissao = (com ?? []).filter((c) => c.tipo_venda === "pendente").length;
  const novasQtd = (novas ?? []).length, novasValor = (novas ?? []).reduce((s, o) => s + Number(o.valor), 0);
  const gargalos = [...semanaMetas.linhas, ...mesMetas.linhas].filter((l) => l.farolRitmo === "vermelho" && l.agenteId)
    .map((l) => `${nomeAg.get(l.agenteId!) ?? "?"}: ${l.nome}`);
  const grandes = rs.acoes.filter((a) => Number(a.valor) >= 20000);
  const e = rs.escapando;
  const motivosPerda = Object.entries(e.perdidas.motivos).sort((a, b) => b[1] - a[1]);
  type Plano = { acao: string; prazo: string | null; status: string; agentes: { nome: string } | null };
  const planosAb = (planos ?? []) as unknown as Plano[];

  const linha = (s: string) => s;
  const resumo = [
    `*Sancho · Relatório semanal ${dataBR(ini)} a ${dataBR(fim)}*`,
    ``,
    `💰 Vendido na semana: ${brl(rs.vendido.total)} (${rs.vendido.qtd} contratos)`,
    `📅 Mês: ${brl(rm.vendido.total)}${metaMes ? ` de ${brl(metaMes)} (${Math.round((rm.vendido.total / metaMes) * 100)}%)` : ""}`,
    `📈 Margem Sancho no mês: ${brl(margem)} · comissões: ${brl(comissoes)}`,
    `🔮 Previsão: 30d ${brl(rs.previsao.d30)} · 90d ${brl(rs.previsao.d90)}`,
    `🆕 Oportunidades novas: ${novasQtd} (${brl(novasValor)})`,
    `⚠️ Em risco: ${e.proposta_sem_retorno.qtd} propostas sem retorno, ${e.previsao_vencida.qtd} previsões vencidas, ${e.paradas.qtd} paradas`,
    e.perdidas.qtd ? `❌ Perdidas: ${e.perdidas.qtd} (${brl(e.perdidas.valor)})${motivosPerda.length ? ` · ${motivosPerda.map(([m, n]) => `${m} ${n}`).join(", ")}` : ""}` : `❌ Nenhuma perda na semana`,
    ``,
    `*Prioridades da semana*`,
    ...rs.acoes.slice(0, 5).map((a, i) => linha(`${i + 1}. ${a.cliente ?? a.nome} (${brl(Number(a.valor))}, ${a.agente ?? "—"}): ${MOTIVO[a.motivo]?.acao}`)),
  ].join("\n");

  return (
    <div className="space-y-5 print:space-y-3">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="titulo text-3xl">Relatório semanal</h1>
          <p className="text-sm text-suave">{dataBR(ini)} a {dataBR(fim)} · preparado pelo agente CEO para a reunião de segunda</p>
        </div>
        <nav className="flex gap-2 text-sm print:hidden">
          <Link href={`/relatorio?semana=${somarDias(ini, -7)}`} className="rounded-full border border-borda bg-superficie px-3 py-1.5">← semana anterior</Link>
          {ini !== inicioSemana(hoje) && <Link href="/relatorio" className="rounded-full border border-borda bg-superficie px-3 py-1.5">esta semana</Link>}
        </nav>
      </header>
      <CopiarTexto texto={resumo} />

      <Bloco titulo="Resultado">
        <Linha r="Vendido na semana" v={`${brl(rs.vendido.total)} · ${rs.vendido.qtd} contratos`} />
        <Linha r="Acumulado do mês" v={`${brl(rm.vendido.total)}${metaMes ? ` de ${brl(metaMes)} (${Math.round((rm.vendido.total / metaMes) * 100)}%)` : ""}`} />
        {Object.entries(rm.vendido.por_vertical).map(([v, val]) => <Linha key={v} r={`· ${NOME_VERTICAL[v] ?? v}`} v={brl(Number(val))} />)}
        <Linha r="Margem Sancho no mês (20%)" v={brl(margem)} />
        <Linha r="Comissões do mês" v={`${brl(comissoes)}${pendentesComissao ? ` · ${pendentesComissao} vendas com tipo a classificar` : ""}`} />
        <Linha r="Recebido no mês / a receber" v={`${brl(rm.recebido.total)} / ${brl(rm.a_receber.total)}`} />
      </Bloco>

      <Bloco titulo="Oportunidades">
        <Linha r="Novas na semana" v={`${novasQtd} · ${brl(novasValor)}`} />
        <Linha r="Em aberto (ponderado)" v={`${brl(rs.aberto.total)} (${brl(rs.aberto.ponderado)})`} />
        <Linha r="Previsão 30 / 60 / 90 dias" v={`${brl(rs.previsao.d30)} / ${brl(rs.previsao.d60)} / ${brl(rs.previsao.d90)}`} />
      </Bloco>

      <Bloco titulo="Riscos">
        <Linha r="Propostas sem retorno" v={`${e.proposta_sem_retorno.qtd} · ${brl(e.proposta_sem_retorno.valor)}`} />
        <Linha r="Previsão de fechamento vencida" v={`${e.previsao_vencida.qtd} · ${brl(e.previsao_vencida.valor)}`} />
        <Linha r="Negociações paradas" v={`${e.paradas.qtd} · ${brl(e.paradas.valor)}`} />
        <Linha r="Perdidas na semana" v={`${e.perdidas.qtd} · ${brl(e.perdidas.valor)}${motivosPerda.length ? ` · ${motivosPerda.map(([m, n]) => `${m} ${n}`).join(", ")}` : ""}`} />
      </Bloco>

      <Bloco titulo="Gargalos (indicadores no vermelho)">
        {gargalos.length ? <ul className="list-disc pl-5 text-sm">{gargalos.slice(0, 10).map((g) => <li key={g}>{g}</li>)}</ul>
          : <p className="text-sm text-suave">Nenhum indicador no vermelho.</p>}
      </Bloco>

      <Bloco titulo="Decisões pendentes">
        {grandes.length > 0 && (
          <ul className="space-y-1 text-sm">
            {grandes.map((a) => (
              <li key={a.id}>💼 <a href={linkRD(a.rd_id)} target="_blank" rel="noreferrer" className="font-medium underline">{a.cliente ?? a.nome}</a> · {brl(Number(a.valor))} · {a.agente ?? "—"} · {MOTIVO[a.motivo]?.rotulo.toLowerCase()} há {a.dias_na_etapa} dias: decidir abordagem</li>
            ))}
          </ul>
        )}
        {planosAb.length > 0 && (
          <ul className="mt-2 space-y-1 text-sm">{planosAb.map((p, i) => <li key={i}>📌 {p.acao} · {p.agentes?.nome ?? "sem responsável"}{p.prazo ? ` · prazo ${dataBR(p.prazo)}` : ""}</li>)}</ul>
        )}
        {grandes.length === 0 && planosAb.length === 0 && <p className="text-sm text-suave">Nenhuma decisão pendente.</p>}
      </Bloco>

      <Bloco titulo="Prioridades da semana">
        <ol className="list-decimal space-y-1 pl-5 text-sm">
          {rs.acoes.slice(0, 8).map((a) => <li key={a.id}><b>{a.cliente ?? a.nome}</b> ({brl(Number(a.valor))}, {a.agente ?? "—"}): {MOTIVO[a.motivo]?.acao}</li>)}
        </ol>
      </Bloco>
    </div>
  );
}

function Bloco({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return <section className="rounded-2xl border border-borda bg-superficie p-4 print:border-0 print:p-0"><h2 className="titulo text-lg">{titulo}</h2><div className="mt-2 space-y-1">{children}</div></section>;
}
function Linha({ r, v }: { r: string; v: string }) {
  return <p className="flex justify-between gap-3 text-sm"><span className="text-suave">{r}</span><b className="text-right tabular-nums">{v}</b></p>;
}
