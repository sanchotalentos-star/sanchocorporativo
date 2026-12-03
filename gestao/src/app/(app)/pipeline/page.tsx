import Link from "next/link";
import { brl } from "@/lib/farol";
import { dataBR } from "@/lib/periodo";
import { agenteAtual, supabaseServidor } from "@/lib/supabase/server";

type Op = {
  id: string; rd_id: string; nome: string; valor: number; origem: string; etapa_rd_id: string | null; etapa_desde: string | null;
  data_evento: string | null; agente_id: string | null;
  clientes: { nome: string } | null; talentos: { nome: string } | null; agentes: { nome: string } | null;
};
type Etapa = { rd_id: string; nome: string; ordem: number | null; probabilidade: number | null; funil_rd_id: string };

const ORIGEM: Record<string, string> = { ativo: "Ativa", inbound: "Passiva", indicacao: "BV", indefinida: "A classificar" };

export default async function Pipeline({ searchParams }: { searchParams: Promise<{ agente?: string; funil?: string }> }) {
  const sp = await searchParams;
  const eu = (await agenteAtual())!;
  const sb = await supabaseServidor();

  const [{ data: funis }, { data: etapasTodas }, { data: agentes }, { data: conf }] = await Promise.all([
    sb.from("funis").select("rd_id, nome").order("nome"),
    sb.from("funil_etapas").select("rd_id, nome, ordem, probabilidade, funil_rd_id").order("ordem"),
    sb.from("agentes").select("id, nome").eq("ativo", true).order("nome"),
    sb.from("configuracoes").select("valor").eq("chave", "dias_oportunidade_parada").maybeSingle(),
  ]);
  const funil = sp.funil ?? funis?.[0]?.rd_id;
  const etapas = ((etapasTodas ?? []) as Etapa[]).filter((e) => e.funil_rd_id === funil);
  const filtroAgente = sp.agente ?? (eu.papel === "consultor" ? eu.id : "todos");
  const diasParada = Number(conf?.valor ?? 7);

  let q = sb.from("oportunidades")
    .select("id, rd_id, nome, valor, origem, etapa_rd_id, etapa_desde, data_evento, agente_id, clientes(nome), talentos(nome), agentes(nome)")
    .eq("status", "aberta").in("etapa_rd_id", etapas.map((e) => e.rd_id)).order("valor", { ascending: false });
  if (filtroAgente !== "todos") q = q.eq("agente_id", filtroAgente);
  const ops = ((await q).data ?? []) as unknown as Op[];

  const total = ops.reduce((s, o) => s + Number(o.valor), 0);
  const ponderado = ops.reduce((s, o) => s + Number(o.valor) * (Number(etapas.find((e) => e.rd_id === o.etapa_rd_id)?.probabilidade ?? 0) / 100), 0);
  const link = (p: Record<string, string>) => "/pipeline?" + new URLSearchParams({ ...(funil ? { funil } : {}), agente: filtroAgente, ...p }).toString();

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="titulo text-3xl">Pipeline</h1>
          <p className="text-sm text-suave">Espelho do RD Station · {ops.length} abertas · <b className="text-texto">{brl(total)}</b> · ponderado <b className="text-texto">{brl(ponderado)}</b></p>
        </div>
        {(funis?.length ?? 0) > 1 && (
          <div className="flex gap-1 overflow-x-auto">
            {funis!.map((f) => (
              <Link key={f.rd_id} href={link({ funil: f.rd_id })} className={`whitespace-nowrap rounded-full px-3 py-1 text-sm border ${f.rd_id === funil ? "bg-texto text-white border-texto" : "border-borda"}`}>{f.nome}</Link>
            ))}
          </div>
        )}
      </header>

      <div className="flex gap-2 overflow-x-auto pb-1 -mx-4 px-4">
        {[{ id: "todos", nome: "Todos" }, ...(agentes ?? [])].map((a) => (
          <Link key={a.id} href={link({ agente: a.id })}
            className={`whitespace-nowrap rounded-full px-3 py-1.5 text-sm border ${filtroAgente === a.id ? "bg-marca border-marca font-semibold" : "border-borda bg-superficie"}`}>
            {a.id === eu.id ? "Eu" : a.nome.split(" ")[0]}
          </Link>
        ))}
      </div>

      <div className="flex gap-3 overflow-x-auto snap-x snap-mandatory pb-4 -mx-4 px-4">
        {etapas.map((e) => {
          const daEtapa = ops.filter((o) => o.etapa_rd_id === e.rd_id);
          const soma = daEtapa.reduce((s, o) => s + Number(o.valor), 0);
          return (
            <section key={e.rd_id} className="snap-start shrink-0 w-[82vw] sm:w-72 rounded-2xl bg-superficie/60 border border-borda p-3">
              <header className="mb-2">
                <h2 className="font-semibold text-sm">{e.nome} <span className="text-suave font-normal">({daEtapa.length})</span></h2>
                <p className="text-xs text-suave">{brl(soma)}{e.probabilidade !== null && ` · ${e.probabilidade}%`}</p>
              </header>
              <div className="space-y-2">
                {daEtapa.map((o) => {
                  const dias = o.etapa_desde ? Math.floor((Date.now() - new Date(o.etapa_desde).getTime()) / 86400000) : 0;
                  const parada = dias > diasParada;
                  return (
                    <a key={o.id} href={`https://crm.rdstation.com/app/deals/${o.rd_id}`} target="_blank" rel="noreferrer"
                      className={`block rounded-xl bg-superficie p-3 shadow-sm border ${parada ? "border-farol-vermelho/60" : "border-transparent"}`}>
                      <p className="text-sm font-medium leading-snug">{o.clientes?.nome ?? o.nome}</p>
                      <p className="text-xs text-suave truncate">{o.talentos?.nome ?? "Talento não informado"}{o.data_evento && ` · evento ${dataBR(o.data_evento)}`}</p>
                      <div className="mt-2 flex items-center justify-between text-xs">
                        <b className="text-sm">{brl(Number(o.valor))}</b>
                        <span className="text-suave">{ORIGEM[o.origem]} · {o.agentes?.nome.split(" ")[0] ?? "sem dono"}</span>
                      </div>
                      {parada && <p className="mt-1 text-xs font-medium text-farol-vermelho">⏳ parada há {dias} dias</p>}
                    </a>
                  );
                })}
                {daEtapa.length === 0 && <p className="text-xs text-suave py-4 text-center">Vazia</p>}
              </div>
            </section>
          );
        })}
        {etapas.length === 0 && <p className="text-sm text-suave">Nenhum funil sincronizado ainda. Rode a sincronização com o RD.</p>}
      </div>
    </div>
  );
}
