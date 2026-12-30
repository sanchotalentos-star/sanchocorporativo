import Link from "next/link";
import { redirect } from "next/navigation";
import { COR_FAROL, fmt } from "@/components/BarraMeta";
import { BotaoSincronizar } from "@/components/BotaoSincronizar";
import { MetaEditavel } from "@/components/MetaEditavel";
import { atingimento, brl, farol } from "@/lib/farol";
import { carregarMetas } from "@/lib/metas";
import { agenteAtual, supabaseServidor } from "@/lib/supabase/server";

const ORIGEM: Record<string, string> = { ativo: "Venda ativa", inbound: "Passiva (cliente nos procurou)", indicacao: "Indicação (BV)", indefinida: "A classificar" };

export default async function Painel() {
  const eu = (await agenteAtual())!;
  if (eu.papel === "consultor") redirect("/hoje");
  const sb = await supabaseServidor();

  const [semana, mes, { data: agentes }, { data: abertas }, { data: etapas }, { data: sync }] = await Promise.all([
    carregarMetas(sb, "semana"),
    carregarMetas(sb, "mes"),
    sb.from("agentes").select("id, nome, papel").eq("ativo", true).neq("papel", "leitura").order("nome"),
    sb.from("oportunidades").select("valor, etapa_rd_id, previsao_fechamento").eq("status", "aberta"),
    sb.from("funil_etapas").select("rd_id, probabilidade"),
    sb.from("sync_execucoes").select("iniciada_em, erro").order("iniciada_em", { ascending: false }).limit(1).maybeSingle(),
  ]);

  const p = mes.periodo;
  const fatMes = mes.time.get("faturamento") ?? 0;
  const metaCol = mes.linhas.find((l) => l.agenteId === null && l.metrica === "faturamento");
  const prob = new Map((etapas ?? []).map((e) => [e.rd_id, Number(e.probabilidade ?? 0) / 100]));
  // Projeção = já faturado + pipeline ponderado com previsão de fechamento dentro do mês
  const pondMes = (abertas ?? [])
    .filter((o) => o.previsao_fechamento && o.previsao_fechamento >= p.inicio && o.previsao_fechamento <= p.fim)
    .reduce((s, o) => s + Number(o.valor) * (prob.get(o.etapa_rd_id ?? "") ?? 0), 0);
  const projecao = fatMes + pondMes;
  const pipeTotal = (abertas ?? []).reduce((s, o) => s + Number(o.valor), 0);
  const pipePond = (abertas ?? []).reduce((s, o) => s + Number(o.valor) * (prob.get(o.etapa_rd_id ?? "") ?? 0), 0);
  const fatProj = farol(atingimento(projecao, metaCol?.base ?? null));

  // rankings do mês corrente
  const { data: ganhasDoMes } = await sb.from("oportunidades").select("valor, origem, talentos(nome)")
    .eq("status", "ganha").gte("fechada_em", p.inicio).lte("fechada_em", p.fim + "T23:59:59");
  const agrupa = (lista: { valor: number }[], chave: (x: never) => string) => {
    const m = new Map<string, number>();
    for (const x of lista) m.set(chave(x as never), (m.get(chave(x as never)) ?? 0) + Number(x.valor));
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  };
  const lista = (ganhasDoMes ?? []) as unknown as { valor: number; origem: string; talentos: { nome: string } | null }[];
  const porOrigem = agrupa(lista, (x: { origem: string }) => ORIGEM[x.origem] ?? x.origem);
  const porTalento = agrupa(lista, (x: { talentos: { nome: string } | null }) => x.talentos?.nome ?? "Não informado").slice(0, 8);

  const ultima = sync ? new Date(sync.iniciada_em).toLocaleString("pt-BR", { timeZone: "America/Fortaleza", dateStyle: "short", timeStyle: "short" }) + (sync.erro ? " (com erro)" : "") : "nunca";
  const consultores = (agentes ?? []).filter((a) => semana.linhas.some((l) => l.agenteId === a.id) || mes.linhas.some((l) => l.agenteId === a.id));

  return (
    <div className="space-y-5">
      <header className="flex items-start justify-between gap-3">
        <div>
          <h1 className="titulo text-3xl">Painel</h1>
          <p className="text-sm text-suave">{new Date(p.inicio + "T12:00:00Z").toLocaleDateString("pt-BR", { month: "long", year: "numeric" })}</p>
        </div>
        <div className="flex flex-col items-end gap-2">
          {eu.papel === "gestor" && <BotaoSincronizar ultima={ultima} />}
          <span className="flex gap-3 text-xs"><Link href="/receita" className="text-marca-escura underline">Inteligência de Receita</Link><Link href="/relatorio" className="text-marca-escura underline">Relatório semanal</Link></span>
        </div>
      </header>

      <section className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Kpi rotulo="Faturamento do mês" valor={brl(fatMes)} sub={metaCol ? `meta ${brl(metaCol.base)}` : "sem meta coletiva"} />
        <Kpi rotulo="Projeção do mês" valor={brl(projecao)} sub={metaCol ? `${Math.round(atingimento(projecao, metaCol.base) ?? 0)}% da meta · faturado + previsto no mês` : "faturado + pipeline previsto no mês"} farolCor={COR_FAROL[fatProj]} />
        <Kpi rotulo="Pipeline ponderado" valor={brl(pipePond)} sub={`de ${brl(pipeTotal)} em aberto`} />
        <Kpi rotulo="Contratos no mês" valor={String(mes.time.get("contratos") ?? 0)} sub={`ticket médio ${brl(mes.time.get("ticket_medio") ?? 0)}`} />
      </section>

      {metaCol && (
        <section className="rounded-2xl bg-texto p-4 text-white">
          <h2 className="titulo text-lg text-marca">🧡 Placar do time Sancho</h2>
          <div className="mt-3 [&_.text-suave]:text-white/60 [&_.text-texto]:text-white [&_.bg-fundo]:bg-white/15"><MetaEditavel m={{ ...metaCol, nome: "Faturamento coletivo" }} periodo="mes" inicio={mes.periodo.inicio} editavel={eu.papel === "gestor"} /></div>
        </section>
      )}

      <section className="rounded-2xl bg-superficie border border-borda p-4">
        <div className="flex items-center justify-between">
          <h2 className="titulo text-lg">Semáforo da semana</h2>
          <Legenda />
        </div>
        <div className="mt-3 space-y-3">
          {consultores.map((a) => {
            const minhas = semana.linhas.filter((l) => l.agenteId === a.id);
            const mesDele = mes.linhas.filter((l) => l.agenteId === a.id);
            return (
              <details key={a.id} className="group rounded-xl border border-borda p-3">
                <summary className="flex cursor-pointer list-none items-center gap-3">
                  <span className="w-28 shrink-0 font-semibold truncate">{a.nome}</span>
                  <span className="flex flex-wrap gap-1.5">
                    {[...minhas, ...mesDele].map((l) => (
                      <span key={l.metrica + l.base} title={`${l.nome}: ${fmt(l.realizado, l.unidade)} / ${fmt(l.base, l.unidade)}`}
                        className={`h-4 w-4 rounded-full ${COR_FAROL[l.farolRitmo]} ${l.nivel ? "ring-2 ring-offset-1 ring-marca" : ""}`} />
                    ))}
                  </span>
                  <span className="ml-auto text-xs text-suave group-open:rotate-180 transition">▾</span>
                </summary>
                <div className="mt-3 grid gap-3 md:grid-cols-2">
                  {minhas.map((l) => <MetaEditavel key={"s" + l.metrica} m={l} periodo="semana" inicio={semana.periodo.inicio} editavel={eu.papel === "gestor"} />)}
                  {mesDele.map((l) => <MetaEditavel key={"m" + l.metrica} m={l} periodo="mes" inicio={mes.periodo.inicio} editavel={eu.papel === "gestor"} />)}
                </div>
              </details>
            );
          })}
          {consultores.length === 0 && <p className="text-sm text-suave">Nenhuma meta definida. <Link href="/metas" className="underline">Definir metas</Link></p>}
        </div>
      </section>

      <section className="grid gap-3 md:grid-cols-2">
        <Ranking titulo="Faturamento por origem (mês)" itens={porOrigem} />
        <Ranking titulo="Faturamento por talento (mês)" itens={porTalento} />
      </section>
    </div>
  );
}

function Kpi({ rotulo, valor, sub, farolCor }: { rotulo: string; valor: string; sub: string; farolCor?: string }) {
  return (
    <div className="rounded-2xl bg-superficie border border-borda p-3">
      <p className="text-xs text-suave flex items-center gap-1.5">{farolCor && <span className={`h-2.5 w-2.5 rounded-full ${farolCor}`} />}{rotulo}</p>
      <p className="mt-1 text-xl font-bold tabular-nums">{valor}</p>
      <p className="text-xs text-suave">{sub}</p>
    </div>
  );
}

function Ranking({ titulo, itens }: { titulo: string; itens: [string, number][] }) {
  const max = itens[0]?.[1] ?? 1;
  return (
    <div className="rounded-2xl bg-superficie border border-borda p-4">
      <h3 className="font-semibold text-sm">{titulo}</h3>
      <ul className="mt-2 space-y-2">
        {itens.map(([nome, v]) => (
          <li key={nome} className="text-sm">
            <div className="flex justify-between"><span className="truncate">{nome}</span><b className="tabular-nums">{brl(v)}</b></div>
            <div className="mt-1 h-1.5 rounded-full bg-fundo"><div className="h-full rounded-full bg-marca" style={{ width: `${(v / max) * 100}%` }} /></div>
          </li>
        ))}
        {itens.length === 0 && <li className="text-sm text-suave">Nenhum contrato fechado no mês ainda.</li>}
      </ul>
    </div>
  );
}

function Legenda() {
  return (
    <span className="flex gap-2 text-[11px] text-suave">
      {[["vermelho", "≤40%"], ["amarelo", "41–84%"], ["verde", "85–100%"], ["vinho", ">100%"]].map(([c, r]) => (
        <span key={c} className="flex items-center gap-1"><span className={`h-2.5 w-2.5 rounded-full ${COR_FAROL[c]}`} />{r}</span>
      ))}
    </span>
  );
}
