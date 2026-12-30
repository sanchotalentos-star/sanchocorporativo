import Link from "next/link";
import { AcoesEvento } from "@/components/AcoesEvento";
import { EventosAnunciados } from "@/components/EventosAnunciados";
import { CATEGORIA, quando, SERVICO } from "@/lib/eventos";
import { carregarCalendario, chaveEdicao, ocasiaoDe } from "@/lib/eventosServidor";
import { dataBR, hojeISO } from "@/lib/periodo";
import { agenteAtual, supabaseServidor } from "@/lib/supabase/server";

const FILTROS = [["abertas", "Janela aberta"], ["todos", "Próximos 12 meses"], ["corporativo", "Corporativo"], ["entidade", "Congressos e feiras"], ["data_profissional", "Datas comemorativas"], ["campanha", "Campanhas"]] as const;

export default async function Eventos({ searchParams }: { searchParams: Promise<{ ver?: string }> }) {
  const sp = await searchParams;
  const ver = FILTROS.some(([f]) => f === sp.ver) ? sp.ver! : "abertas";
  const eu = (await agenteAtual())!;
  const sb = await supabaseServidor();
  const hoje = hojeISO();
  const { cal, acompanhamentos } = await carregarCalendario(sb, hoje);
  const meus = new Map(acompanhamentos.filter((a) => a.agente_id === eu.id).map((a) => [chaveEdicao(a.evento_id, a.edicao), a.status]));
  const doTime = new Set(acompanhamentos.filter((a) => a.status === "prospectado").map((a) => chaveEdicao(a.evento_id, a.edicao)));
  const lista = cal.filter((i) => ver === "abertas" ? i.janela.estado === "aberta" : ver === "todos" ? true : i.evento.categoria === ver);
  const abertas = cal.filter((i) => i.janela.estado === "aberta").length;

  return (
    <div className="space-y-5">
      <header>
        <h1 className="titulo text-3xl">Calendário de eventos</h1>
        <p className="text-sm text-suave">Eventos que se repetem todo ano em empresas, órgãos e entidades, e eventos anunciados no Brasil. A janela mostra quando abordar: com antecedência para a empresa ainda estar contratando. {abertas} com janela aberta agora.</p>
      </header>

      <nav className="-mx-4 flex gap-2 overflow-x-auto px-4">
        {FILTROS.map(([f, r]) => (
          <Link key={f} href={`/eventos?ver=${f}`} className={`shrink-0 rounded-full border px-3 py-1.5 text-sm ${ver === f ? "border-texto bg-texto text-white" : "border-borda bg-superficie"}`}>{r}</Link>
        ))}
      </nav>

      <ul className="space-y-2">
        {lista.map((i) => {
          const k = chaveEdicao(i.evento.id, i.edicao.inicio);
          const e = i.evento;
          return (
            <li key={k} className="rounded-2xl border border-borda bg-superficie p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-marca-escura">{CATEGORIA[e.categoria] ?? e.categoria} · {quando(i)}{e.confirmar_data ? " (mês das últimas edições, confirmar data)" : ""}</p>
                  <p className="font-semibold">{e.fonte_url ? <a href={e.fonte_url} target="_blank" rel="noreferrer" className="hover:underline">{e.nome}</a> : e.nome}</p>
                  {e.descricao && <p className="text-sm text-suave">{e.descricao}</p>}
                  <p className="mt-1 text-sm"><b>Quem abordar:</b> {e.publico ?? e.organizador ?? "organizadores e empresas participantes"}</p>
                  <p className="text-xs text-suave">
                    {[e.local && `${e.local}${e.uf && e.local !== e.uf ? "/" + e.uf : ""}`, e.organizador && `Organização: ${e.organizador}`, e.servicos.length ? "Oferecer: " + e.servicos.map((s) => SERVICO[s] ?? s).join(", ") : null].filter(Boolean).join(" · ")}
                  </p>
                </div>
                <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold ${i.janela.estado === "aberta" ? "bg-farol-verde/15 text-farol-verde" : i.janela.estado === "cedo" ? "bg-marca/15 text-marca-escura" : "bg-borda text-suave"}`}>
                  {i.edicao.anoTodo ? "Janela o ano todo" : i.janela.estado === "aberta" ? `Prospectar até ${dataBR(i.janela.fecha)}` : i.janela.estado === "cedo" ? `Prospectar a partir de ${dataBR(i.janela.abre)}` : "Janela encerrada"}
                </span>
              </div>
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                <AcoesEvento eventoId={e.id} edicao={i.edicao.inicio} ocasiao={ocasiaoDe(e.nome)} status={meus.get(k) ?? null} />
                {!meus.has(k) && doTime.has(k) && <span className="text-xs text-suave">Já prospectado por alguém do time</span>}
              </div>
            </li>
          );
        })}
        {lista.length === 0 && <li className="text-sm text-suave">Nenhum evento neste filtro.</li>}
      </ul>

      <EventosAnunciados />
    </div>
  );
}
