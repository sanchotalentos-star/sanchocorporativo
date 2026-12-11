import Link from "next/link";
import { redirect } from "next/navigation";
import { brl } from "@/lib/farol";
import { engenhariaReversa, taxasHistoricas } from "@/lib/funil";
import { carregarRealizado } from "@/lib/metas";
import { diasUteis, fimMes, hojeISO, inicioMes, inicioSemana, somarDias } from "@/lib/periodo";
import { agenteAtual, supabaseServidor } from "@/lib/supabase/server";
import { EditorIndicadores } from "@/components/EditorIndicadores";
import { copiarMetas, salvarMetas } from "./acoes";

const METRICAS_SEMANA = ["ligacoes", "ligacoes_efetivas", "whatsapp", "followups", "reunioes_agendadas", "reunioes_realizadas", "propostas", "indicacoes_solicitadas"];
const METRICAS_MES = ["faturamento", "contratos", "propostas", "valor_proposto", "clientes_reativados", "indicacoes_recebidas"];

export default async function Metas({ searchParams }: { searchParams: Promise<{ periodo?: string; proxima?: string }> }) {
  const sp = await searchParams;
  const eu = (await agenteAtual())!;
  if (eu.papel !== "gestor") redirect("/hoje");
  const periodo = sp.periodo === "mes" ? "mes" : "semana";
  const hoje = hojeISO();
  const atual = periodo === "semana" ? inicioSemana(hoje) : inicioMes(hoje);
  const proximoInicio = periodo === "semana" ? somarDias(atual, 7) : somarDias(fimMes(hoje), 1);
  const anterior = periodo === "semana" ? somarDias(atual, -7) : inicioMes(somarDias(atual, -1));
  const inicio = sp.proxima ? proximoInicio : atual;

  const sb = await supabaseServidor();
  const [{ data: agentes }, { data: metricas }, { data: metas }, hist, { data: fatMes }] = await Promise.all([
    sb.from("agentes").select("id, nome, papel, rd_nome_agente, foco").eq("ativo", true).neq("papel", "leitura").order("nome"),
    sb.from("metricas").select("codigo, nome, unidade, grupo").order("ordem"),
    sb.from("metas").select("agente_id, metrica, valor_base, valor_desafio, valor_superacao").eq("periodo", periodo).eq("inicio", inicio),
    carregarRealizado(sb, somarDias(hoje, -90), hoje),
    sb.from("metas").select("agente_id, valor_base").eq("periodo", "mes").eq("metrica", "faturamento").eq("inicio", inicioMes(inicio)),
  ]);
  // indicadores de cada papel (configuracoes.metricas_por_agente); sem configuração, usa a lista padrão
  const { data: confMetricas } = await sb.from("configuracoes").select("valor").eq("chave", "metricas_por_agente").maybeSingle();
  const porAgente = (confMetricas?.valor ?? {}) as Record<string, { semana?: string[]; mes?: string[] }>;
  const metricasDe = (rdNome: string | null) => (rdNome && porAgente[rdNome]?.[periodo]) || codigos;
  const metaFat = new Map((fatMes ?? []).map((m) => [m.agente_id, Number(m.valor_base)]));
  const codigos = periodo === "semana" ? METRICAS_SEMANA : METRICAS_MES;
  const info = new Map((metricas ?? []).map((m) => [m.codigo, m]));
  const valor = (ag: string | null, met: string, nivel: "valor_base" | "valor_desafio" | "valor_superacao") =>
    metas?.find((m) => m.agente_id === ag && m.metrica === met)?.[nivel] ?? "";
  const linhas = [
    ...(agentes ?? []).map((a) => ({ id: a.id, nome: a.nome, rdNome: a.rd_nome_agente as string | null, foco: a.foco as string | null })),
    { id: "coletiva", nome: "🧡 Meta coletiva Sancho", rdNome: null, foco: null },
  ];
  const fmtData = (s: string) => new Date(s + "T12:00:00Z").toLocaleDateString("pt-BR", periodo === "semana" ? { day: "2-digit", month: "2-digit" } : { month: "long", year: "numeric" });

  return (
    <div className="space-y-5">
      <header>
        <h1 className="titulo text-3xl">Metas</h1>
        <p className="text-sm text-suave">Base, desafio e superação. Deixe a base vazia para não ter meta naquela métrica.</p>
      </header>

      <nav className="flex flex-wrap gap-2">
        {[["semana", "Semanais"], ["mes", "Mensais"]].map(([p, r]) => (
          <Link key={p} href={`/metas?periodo=${p}`} className={`rounded-full px-3 py-1.5 text-sm border ${periodo === p && !sp.proxima ? "bg-texto text-white border-texto" : "border-borda bg-superficie"}`}>{r} (atual)</Link>
        ))}
        <Link href={`/metas?periodo=${periodo}&proxima=1`} className={`rounded-full px-3 py-1.5 text-sm border ${sp.proxima ? "bg-texto text-white border-texto" : "border-borda bg-superficie"}`}>
          Próxima {periodo === "semana" ? "semana" : "mês"}
        </Link>
      </nav>

      <form action={copiarMetas} className="flex items-center gap-2 text-sm">
        <input type="hidden" name="periodo" value={periodo} />
        <input type="hidden" name="de" value={sp.proxima ? atual : anterior} />
        <input type="hidden" name="para" value={inicio} />
        <button className="rounded-xl border border-borda bg-superficie px-3 py-1.5">⧉ Copiar metas {sp.proxima ? "do período atual" : "do período anterior"}</button>
        <span className="text-suave">para {periodo === "semana" ? "a semana de" : ""} {fmtData(inicio)}</span>
      </form>

      <form action={salvarMetas} className="space-y-4">
        <input type="hidden" name="periodo" value={periodo} />
        <input type="hidden" name="inicio" value={inicio} />
        {linhas.map((a) => (
          <fieldset key={a.id} className="rounded-2xl bg-superficie border border-borda p-4">
            <legend className="px-1 font-semibold">{a.nome}</legend>
            {a.id !== "coletiva" && a.rdNome && (
              <div className="mb-2 text-right">
                <EditorIndicadores rdNome={a.rdNome} nome={a.nome}
                  metricas={(metricas ?? []).map((m) => ({ codigo: m.codigo, nome: m.nome, grupo: m.grupo }))}
                  semana={porAgente[a.rdNome]?.semana ?? METRICAS_SEMANA} mes={porAgente[a.rdNome]?.mes ?? METRICAS_MES} />
              </div>
            )}
            {a.foco && <p className="-mt-1 mb-1 text-xs text-suave">{a.foco}</p>}
            {a.id !== "coletiva" && <Sugestao hist={hist.get(a.id)} metaMes={metaFat.get(a.id)} periodo={periodo} uteis={periodo === "semana" ? 5 : diasUteis(inicioMes(inicio), fimMes(inicio))} />}
            <div className="mt-2 overflow-x-auto">
              <table className="w-full text-sm">
                <thead><tr className="text-left text-xs text-suave"><th className="py-1 pr-2 font-normal">Métrica</th><th className="font-normal">Base</th><th className="font-normal">Desafio</th><th className="font-normal">Superação</th></tr></thead>
                <tbody>
                  {(a.id === "coletiva" ? ["faturamento", "contratos"] : metricasDe(a.rdNome)).map((c) => (
                    <tr key={c}>
                      <td className="py-1 pr-2 whitespace-nowrap">{info.get(c)?.nome}{info.get(c)?.unidade === "moeda" && " (R$)"}</td>
                      {(["base", "desafio", "superacao"] as const).map((n) => (
                        <td key={n} className="py-1 pr-1">
                          <input name={`m|${a.id}|${c}|${n}`} inputMode="decimal" defaultValue={String(valor(a.id === "coletiva" ? null : a.id, c, `valor_${n}`))}
                            className="w-24 rounded-lg border border-borda px-2 py-1.5 tabular-nums outline-none focus:border-marca" />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </fieldset>
        ))}
        <button className="sticky bottom-20 md:bottom-4 w-full rounded-2xl bg-texto py-3.5 font-semibold text-white shadow-lg">Salvar metas</button>
      </form>
    </div>
  );
}

/** Funil reverso a partir da meta mensal de faturamento do consultor (R$ 40 mil se ainda não definida). */
function Sugestao({ hist, metaMes = 40000, periodo, uteis }: { hist?: Map<string, number>; metaMes?: number; periodo: string; uteis: number }) {
  const h = Object.fromEntries(hist ?? []);
  const t = taxasHistoricas(h);
  const ticket = h.ticket_medio || 8000;
  const r = engenhariaReversa(metaMes, ticket, t, periodo === "semana" ? 21 : uteis);
  const fator = periodo === "semana" ? 5 / 21 : 1;
  const real = Object.values(t.fonte).filter((f) => f === "real").length;
  return (
    <details className="mt-1 rounded-xl bg-fundo p-3 text-xs">
      <summary className="cursor-pointer font-medium text-marca-escura">💡 Funil reverso: o que é preciso para {brl(metaMes)}/mês</summary>
      <p className="mt-2">
        Ticket médio {brl(ticket)} → <b>{r.contratos}</b> contratos → <b>{r.propostas}</b> propostas → <b>{r.reunioes}</b> reuniões →{" "}
        <b>{r.efetivas}</b> ligações efetivas → <b>{r.ligacoes}</b> ligações (~<b>{r.ligacoesPorDia}/dia</b>).
      </p>
      {periodo === "semana" && (
        <p className="mt-1">Por semana: ~{Math.ceil(r.ligacoes * fator)} ligações, {Math.ceil(r.efetivas * fator)} efetivas, {Math.ceil(r.reunioes * fator)} reuniões, {Math.ceil(r.propostas * fator)} propostas.</p>
      )}
      <p className="mt-1 text-suave">
        Taxas: {(t.efetividade_ligacao * 100).toFixed(0)}% efetividade · {(t.efetiva_para_reuniao * 100).toFixed(0)}% efetiva→reunião ·{" "}
        {(t.reuniao_para_proposta * 100).toFixed(0)}% reunião→proposta · {(t.proposta_para_contrato * 100).toFixed(0)}% proposta→contrato
        ({real} de 4 vindas do histórico de 90 dias; as demais são padrão).
      </p>
    </details>
  );
}
