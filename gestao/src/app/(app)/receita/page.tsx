import Link from "next/link";
import { redirect } from "next/navigation";
import { MetaVertical } from "@/components/MetaVertical";
import { brl } from "@/lib/farol";
import { fimMes, hojeISO, inicioMes, somarDias } from "@/lib/periodo";
import { carregarReceita, linkRD, MOTIVO, NOME_VERTICAL, VERTICAIS } from "@/lib/receita";
import { agenteAtual, supabaseServidor } from "@/lib/supabase/server";

export default async function Receita({ searchParams }: { searchParams: Promise<{ mes?: string }> }) {
  const sp = await searchParams;
  const eu = (await agenteAtual())!;
  if (eu.papel === "consultor") redirect("/hoje");
  const hoje = hojeISO();
  const inicio = sp.mes && /^\d{4}-\d{2}$/.test(sp.mes) ? `${sp.mes}-01` : inicioMes(hoje);
  const fim = fimMes(inicio);
  const competencia = inicio.slice(0, 7);
  const anterior = inicioMes(somarDias(inicio, -1)).slice(0, 7);
  const sb = await supabaseServidor();
  const [r, { data: metaCol }, { data: confMetas }] = await Promise.all([
    carregarReceita(sb, inicio, fim),
    sb.from("metas").select("valor_base").is("agente_id", null).eq("metrica", "faturamento").eq("periodo", "mes").eq("inicio", inicio).maybeSingle(),
    sb.from("configuracoes").select("valor").eq("chave", "metas_vertical").maybeSingle(),
  ]);
  const metaMes = metaCol ? Number(metaCol.valor_base) : null;
  const metasV = ((confMetas?.valor ?? {}) as Record<string, Record<string, number>>)[competencia] ?? {};
  const nomeMes = new Date(inicio + "T12:00:00Z").toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
  const pct = (a: number, b: number | null | undefined) => (b ? `${Math.round((a / b) * 100)}%` : "—");
  const e = r.escapando;
  const motivosPerda = Object.entries(e.perdidas.motivos).sort((a, b) => b[1] - a[1]).slice(0, 3);

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="titulo text-3xl">Sancho Inteligência de Receita</h1>
          <p className="text-sm text-suave"><span className="capitalize">{nomeMes}</span> · visão consolidada e por vertical</p>
        </div>
        <nav className="flex gap-2 text-sm">
          <Link href={`/receita?mes=${anterior}`} className="rounded-full border border-borda bg-superficie px-3 py-1.5">← mês anterior</Link>
          {competencia !== hoje.slice(0, 7) && <Link href="/receita" className="rounded-full border border-borda bg-superficie px-3 py-1.5">mês atual</Link>}
          <Link href="/relatorio" className="rounded-full bg-texto px-3 py-1.5 text-white">Relatório semanal →</Link>
        </nav>
      </header>

      <section className="grid gap-3 md:grid-cols-3">
        <Pergunta n={1} q="Quanto vendemos?" valor={brl(r.vendido.total)} sub={`${r.vendido.qtd} contratos · ${metaMes ? `${pct(r.vendido.total, metaMes)} da meta de ${brl(metaMes)}` : "sem meta coletiva"}`} />
        <Pergunta n={2} q="Quanto efetivamente recebemos?" valor={brl(r.recebido.total)} sub={<>no mês · <Link href="/recebimentos" className="underline">registrar recebimentos</Link></>} />
        <Pergunta n={3} q="Quanto temos para receber?" valor={brl(r.a_receber.total)} sub={<>{r.a_receber.qtd} contratos desde {new Date(r.a_receber.desde + "T12:00:00Z").toLocaleDateString("pt-BR")} · <Link href="/recebimentos" className="underline">ver lista</Link></>} />
        <Pergunta n={4} q="Quanto temos em oportunidades abertas?" valor={brl(r.aberto.total)} sub={`${r.aberto.qtd} abertas · ponderado ${brl(r.aberto.ponderado)}${r.aberto.sem_valor ? ` · ${r.aberto.sem_valor} sem valor no RD` : ""}`} />
        <Pergunta n={5} q="Quanto provavelmente vamos fechar?" valor={brl(r.previsao.d90)} sub={`30 dias ${brl(r.previsao.d30)} · 60 dias ${brl(r.previsao.d60)} · 90 dias ${brl(r.previsao.d90)}${r.previsao.estimadas ? ` · ${r.previsao.estimadas} sem data no RD (prazo estimado pela etapa)` : ""}`} />
        <Pergunta n={6} q="O que estamos deixando escapar?" valor={brl(e.paradas.valor + e.proposta_sem_retorno.valor + e.previsao_vencida.valor)}
          sub={`${e.proposta_sem_retorno.qtd} propostas sem retorno · ${e.previsao_vencida.qtd} com previsão vencida · ${e.paradas.qtd} paradas · perdidas no mês: ${brl(e.perdidas.valor)}${motivosPerda.length ? ` (${motivosPerda.map(([m, n]) => `${m} ${n}`).join(", ")})` : ""}`} destaque />
      </section>

      <section className="rounded-2xl border border-borda bg-superficie p-4">
        <h2 className="titulo text-lg"><span className="text-marca-escura">7.</span> O que precisamos fazer nesta semana para vender mais?</h2>
        <ol className="mt-3 space-y-2">
          {r.acoes.slice(0, 8).map((a, i) => (
            <li key={a.id} className="flex gap-3 rounded-xl border border-borda p-3 text-sm">
              <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-marca text-xs font-bold">{i + 1}</span>
              <span className="min-w-0">
                <a href={linkRD(a.rd_id)} target="_blank" rel="noreferrer" className="font-semibold hover:underline">{a.cliente ?? a.nome}</a>
                <span className="text-suave"> · {brl(Number(a.valor))} · {a.agente ?? "sem dono"} · {a.etapa}</span>
                <span className="block"><b className="text-farol-vermelho">{MOTIVO[a.motivo]?.rotulo}</b> há {a.dias_na_etapa} dias → {MOTIVO[a.motivo]?.acao}</span>
              </span>
            </li>
          ))}
          {r.acoes.length === 0 && <li className="text-sm text-suave">Nenhum negócio em risco. Foco em prospecção ativa.</li>}
        </ol>
      </section>

      <section className="rounded-2xl border border-borda bg-superficie p-4 overflow-x-auto">
        <h2 className="titulo text-lg">Por vertical</h2>
        <table className="mt-2 w-full text-sm">
          <thead><tr className="text-left text-xs text-suave"><th className="py-1 font-normal">Vertical</th><th className="font-normal">Vendido</th><th className="font-normal">Meta</th><th className="font-normal">Atingido</th><th className="font-normal">Recebido</th><th className="font-normal">Aberto (ponderado)</th></tr></thead>
          <tbody>
            {VERTICAIS.map((v) => {
              const vend = Number(r.vendido.por_vertical[v] ?? 0);
              const meta = metasV[v] ?? null;
              const ab = r.aberto.por_vertical[v];
              return (
                <tr key={v} className="border-t border-borda">
                  <td className="py-2 pr-3 font-medium">{NOME_VERTICAL[v]}</td>
                  <td className="tabular-nums">{brl(vend)}</td>
                  <td className="whitespace-nowrap tabular-nums">{meta !== null ? brl(meta) + " " : ""}{eu.papel === "gestor" && <MetaVertical competencia={competencia} vertical={v} valor={meta} />}</td>
                  <td className="tabular-nums">{pct(vend, meta)}</td>
                  <td className="tabular-nums">{brl(Number(r.recebido.por_vertical[v] ?? 0))}</td>
                  <td className="tabular-nums">{ab ? `${brl(Number(ab.total))} (${brl(Number(ab.ponderado))})` : "—"}</td>
                </tr>
              );
            })}
            <tr className="border-t-2 border-texto/20 font-semibold">
              <td className="py-2">Sancho (consolidado)</td><td className="tabular-nums">{brl(r.vendido.total)}</td>
              <td className="tabular-nums">{metaMes ? brl(metaMes) : "—"}</td><td className="tabular-nums">{pct(r.vendido.total, metaMes)}</td>
              <td className="tabular-nums">{brl(r.recebido.total)}</td><td className="tabular-nums">{brl(r.aberto.total)} ({brl(r.aberto.ponderado)})</td>
            </tr>
          </tbody>
        </table>
        <p className="mt-2 text-[11px] text-suave">Vertical definida pelo produto/etapa da negociação no RD. A regra pode ser ajustada.</p>
      </section>
    </div>
  );
}

function Pergunta({ n, q, valor, sub, destaque = false }: { n: number; q: string; valor: string; sub: React.ReactNode; destaque?: boolean }) {
  return (
    <div className={`rounded-2xl border p-4 ${destaque ? "border-farol-vermelho/40 bg-farol-vermelho/5" : "border-borda bg-superficie"}`}>
      <p className="text-xs text-suave"><b className="text-marca-escura">{n}.</b> {q}</p>
      <p className="mt-1 text-2xl font-bold tabular-nums">{valor}</p>
      <p className="mt-1 text-xs text-suave">{sub}</p>
    </div>
  );
}
