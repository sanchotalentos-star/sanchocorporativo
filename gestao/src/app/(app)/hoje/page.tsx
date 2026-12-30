import { Suspense } from "react";
import Link from "next/link";
import { BarraMeta } from "@/components/BarraMeta";
import { LancamentoRapido } from "@/components/LancamentoRapido";
import { brl } from "@/lib/farol";
import { carregarMetas } from "@/lib/metas";
import { carregarReceita, MOTIVO } from "@/lib/receita";
import { AcoesEvento } from "@/components/AcoesEvento";
import { CATEGORIA, quando, tarefasDoDia } from "@/lib/eventos";
import { carregarCalendario, chaveEdicao, ocasiaoDe } from "@/lib/eventosServidor";
import { dataBR, hojeISO, somarDias } from "@/lib/periodo";
import { agenteAtual, supabaseServidor } from "@/lib/supabase/server";

export default async function Hoje() {
  const agente = (await agenteAtual())!;
  const sb = await supabaseServidor();
  const hoje = hojeISO();

  const { data: confParada } = await sb.from("configuracoes").select("valor").eq("chave", "dias_oportunidade_parada").maybeSingle();
  const diasParada = Number(confParada?.valor ?? 7);

  const [semana, mes, streak, followups, paradas, recentesAtiv, clientes, hojeQtd, tarefasRD, pipe] = await Promise.all([
    carregarMetas(sb, "semana"),
    carregarMetas(sb, "mes"),
    sb.rpc("streak_atividades", { p_agente: agente.id }),
    sb.from("atividades").select("id, proximo_passo, proximo_passo_em, cliente_id, clientes(nome)")
      .eq("agente_id", agente.id).not("proximo_passo_em", "is", null).lte("proximo_passo_em", somarDias(hoje, 1))
      .gte("proximo_passo_em", somarDias(hoje, -30)).order("proximo_passo_em"),
    sb.from("oportunidades").select("id, rd_id, nome, valor, etapa_desde, funil_etapas(nome)")
      .eq("agente_id", agente.id).eq("status", "aberta")
      .lt("etapa_desde", new Date(Date.now() - diasParada * 86400000).toISOString()).order("valor", { ascending: false }).limit(5),
    sb.from("atividades").select("cliente_id, ocorrida_em, clientes(id, nome)").eq("agente_id", agente.id)
      .not("cliente_id", "is", null).order("ocorrida_em", { ascending: false }).limit(40),
    sb.from("clientes").select("id, nome").order("nome").limit(2000),
    sb.from("atividades").select("id", { count: "exact", head: true }).eq("agente_id", agente.id).gte("ocorrida_em", hoje + "T03:00:00Z"),
    // tarefas pendentes no RD (agenda de follow-up), vencidas ou para hoje/amanhã
    sb.from("rd_tarefas").select("rd_id, assunto, vence_em, oportunidades(rd_id, nome)").eq("agente_id", agente.id)
      .eq("concluida", false).lte("vence_em", somarDias(hoje, 1) + "T23:59:59").order("vence_em"),
    // agente de pipeline: previsão e negócios em risco desta pessoa
    carregarReceita(sb, hoje, hoje, agente.id).catch(() => null),
  ]);
  // prospecção ativa: eventos com janela aberta viram tarefa diária de quem tem essa função
  const { data: funcao } = await sb.from("agentes").select("prospeccao_eventos").eq("id", agente.id).maybeSingle();
  const eventosHoje = funcao?.prospeccao_eventos
    ? await carregarCalendario(sb, hoje).then(({ cal, acompanhamentos }) =>
        tarefasDoDia(cal, new Set(acompanhamentos.filter((a) => a.agente_id === agente.id).map((a) => chaveEdicao(a.evento_id, a.edicao))))).catch(() => null)
    : null;

  // follow-up resolvido = houve atividade com o mesmo cliente depois de registrado
  const ultimaPorCliente = new Map<string, string>();
  for (const a of recentesAtiv.data ?? []) if (a.cliente_id && !ultimaPorCliente.has(a.cliente_id)) ultimaPorCliente.set(a.cliente_id, a.ocorrida_em);
  type Follow = { id: string; proximo_passo: string | null; proximo_passo_em: string; cliente_id: string | null; clientes: { nome: string } | null };
  const vistos = new Set<string>();
  const pendentes = ((followups.data ?? []) as unknown as Follow[])
    .filter((f) => !f.cliente_id || (ultimaPorCliente.get(f.cliente_id) ?? "") < f.proximo_passo_em + "T23:59:59")
    .filter((f) => { // um por cliente (o mais antigo)
      if (!f.cliente_id) return true;
      if (vistos.has(f.cliente_id)) return false;
      vistos.add(f.cliente_id);
      return true;
    });

  const recentes = [...new Map((recentesAtiv.data ?? []).map((a) => {
    const c = a.clientes as unknown as { id: string; nome: string } | null;
    return [c?.id, c];
  })).values()].filter(Boolean).slice(0, 6) as { id: string; nome: string }[];

  type Parada = { id: string; rd_id: string; nome: string; valor: number; etapa_desde: string; funil_etapas: { nome: string } | null };
  type TarefaRD = { rd_id: string; assunto: string | null; vence_em: string; oportunidades: { rd_id: string; nome: string } | null };
  const tarefas = (tarefasRD.data ?? []) as unknown as TarefaRD[];
  const prioridades = [
    ...tarefas.map((t) => {
      const dia = t.vence_em.slice(0, 10);
      return {
        texto: t.assunto?.trim() || "Tarefa no RD",
        detalhe: `${t.oportunidades?.nome ?? "RD"} · ${dia < hoje ? "vencida em " : ""}${dataBR(dia)}`,
        atrasado: dia < hoje,
        href: t.oportunidades ? `https://crm.rdstation.com/app/deals/${t.oportunidades.rd_id}` : undefined,
      };
    }),
    ...pendentes.map((f) => ({ texto: f.proximo_passo ?? "Follow-up", detalhe: `${f.clientes?.nome ?? "Sem cliente"} · ${f.proximo_passo_em < hoje ? "atrasado desde " : ""}${dataBR(f.proximo_passo_em)}`, atrasado: f.proximo_passo_em < hoje, href: undefined as string | undefined })),
    ...((paradas.data ?? []) as unknown as Parada[]).map((o) => ({
      texto: `Destravar: ${o.nome}`,
      detalhe: `${brl(Number(o.valor))} · parada em ${o.funil_etapas?.nome ?? "?"} há ${Math.floor((Date.now() - new Date(o.etapa_desde).getTime()) / 86400000)} dias`,
      atrasado: false, href: `https://crm.rdstation.com/app/deals/${o.rd_id}`,
    })),
  ].slice(0, 3);

  const minhasSemana = semana.linhas.filter((l) => l.agenteId === agente.id);
  const minhasMes = mes.linhas.filter((l) => l.agenteId === agente.id && ["faturamento", "contratos"].includes(l.metrica));
  const coletiva = mes.linhas.find((l) => l.agenteId === null && l.metrica === "faturamento");
  const nStreak = Number(streak.data ?? 0);
  const primeiroNome = agente.nome.split(" ")[0];

  return (
    <div className="space-y-5">
      <header className="flex items-end justify-between">
        <div>
          <p className="text-sm text-suave">{new Date().toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long", timeZone: "America/Fortaleza" })}</p>
          <h1 className="titulo text-3xl">Bora, {primeiroNome}!</h1>
        </div>
        <div className="text-right">
          <p className="text-2xl font-bold leading-none">{nStreak > 0 ? `🔥 ${nStreak}` : "—"}</p>
          <p className="text-xs text-suave">{nStreak === 1 ? "dia seguido" : "dias seguidos"}</p>
        </div>
      </header>

      <section className="rounded-2xl bg-texto p-4 text-white">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3">
          <h2 className="titulo text-lg text-marca whitespace-nowrap">Suas 3 prioridades</h2>
          <span className="text-xs text-white/60">
            {tarefas.length > 3 && <>{tarefas.length} tarefas pendentes no RD · </>}{hojeQtd.count ?? 0} atividades hoje
          </span>
        </div>
        {prioridades.length === 0 ? (
          <p className="mt-2 text-sm text-white/80">Nenhum follow-up vencendo e nenhuma oportunidade parada. Hora de prospectar! 🚀</p>
        ) : (
          <ol className="mt-2 space-y-2">
            {prioridades.map((p, i) => {
              const corpo = (
                <>
                  <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-marca text-xs font-bold text-texto">{i + 1}</span>
                  <span className="min-w-0">
                    <span className="block font-medium leading-snug">{p.texto}</span>
                    <span className={`block text-xs ${p.atrasado ? "text-farol-amarelo" : "text-white/60"}`}>{p.detalhe}</span>
                  </span>
                </>
              );
              return (
                <li key={i}>
                  {p.href ? <a href={p.href} target="_blank" rel="noreferrer" className="flex gap-3">{corpo}</a> : <div className="flex gap-3">{corpo}</div>}
                </li>
              );
            })}
          </ol>
        )}
      </section>

      {eventosHoje && eventosHoje.length > 0 && (
        <section className="rounded-2xl border border-marca/40 bg-superficie p-4">
          <div className="flex items-baseline justify-between gap-2">
            <p className="titulo text-lg">Eventos para prospectar hoje</p>
            <Link href="/eventos" className="text-xs text-marca-escura underline">calendário</Link>
          </div>
          <p className="text-xs text-suave">Janelas abertas que fecham primeiro. Busque empresas, aborde e marque como prospectado.</p>
          <ul className="mt-3 space-y-3">
            {eventosHoje.map((i) => (
              <li key={i.evento.id} className="border-t border-borda pt-3 first:border-0 first:pt-0">
                <p className="text-xs font-semibold text-marca-escura">{CATEGORIA[i.evento.categoria]} · {quando(i)}{i.edicao.anoTodo ? "" : ` · até ${dataBR(i.janela.fecha)}`}</p>
                <p className="font-semibold">{i.evento.nome}</p>
                <p className="mb-2 text-sm text-suave">Abordar: {i.evento.publico ?? i.evento.organizador ?? "organizadores"}</p>
                <AcoesEvento eventoId={i.evento.id} edicao={i.edicao.inicio} ocasiao={ocasiaoDe(i.evento.nome)} status={null} />
              </li>
            ))}
          </ul>
        </section>
      )}

      {pipe && (pipe.aberto.qtd > 0) && (
        <Link href="/pipeline" className="block rounded-2xl border border-borda bg-superficie p-4">
          <p className="titulo text-lg">Seu pipeline</p>
          <p className="text-sm">Previsão: <b>{brl(pipe.previsao.d30)}</b> em 30 dias · <b>{brl(pipe.previsao.d90)}</b> em 90 dias</p>
          {pipe.acoes.length > 0 && (
            <p className="mt-1 text-xs text-suave">⚠️ {pipe.acoes.length} negócio{pipe.acoes.length > 1 ? "s" : ""} em risco · o maior: <b className="text-texto">{pipe.acoes[0].cliente ?? pipe.acoes[0].nome}</b> ({MOTIVO[pipe.acoes[0].motivo]?.rotulo.toLowerCase()})</p>
          )}
        </Link>
      )}

      <Link href="/prospeccao" className="flex items-center justify-between rounded-2xl border border-marca/40 bg-marca/10 p-4">
        <span><b className="block">🔎 Buscar novas oportunidades</b><span className="text-xs text-suave">O agente pesquisa empresas com motivo para contratar agora</span></span>
        <span aria-hidden className="text-xl">→</span>
      </Link>

      <section className="rounded-2xl bg-superficie p-4 border border-borda">
        <h2 className="titulo text-lg">Metas da semana</h2>
        {minhasSemana.length === 0 ? (
          <p className="mt-2 text-sm text-suave">Sem metas definidas para esta semana. A gestão define em <b>Metas</b>.</p>
        ) : (
          <div className="mt-3 space-y-4">{minhasSemana.map((m) => <BarraMeta key={m.metrica} m={m} />)}</div>
        )}
      </section>

      {(minhasMes.length > 0 || coletiva) && (
        <section className="rounded-2xl bg-superficie p-4 border border-borda">
          <h2 className="titulo text-lg">Mês</h2>
          <div className="mt-3 space-y-4">
            {minhasMes.map((m) => <BarraMeta key={m.metrica} m={m} />)}
            {coletiva && <BarraMeta m={{ ...coletiva, nome: "🧡 Meta coletiva Sancho" }} />}
          </div>
        </section>
      )}

      <p className="text-center text-xs text-suave">
        Ligações, e-mails e reuniões concluídos no RD já contam aqui. Lance só o que o RD não registra. · <Link href="/pipeline" className="underline">ver pipeline</Link>
      </p>

      <Suspense>
        <LancamentoRapido recentes={recentes} todos={(clientes.data ?? []) as { id: string; nome: string }[]} />
      </Suspense>
    </div>
  );
}
