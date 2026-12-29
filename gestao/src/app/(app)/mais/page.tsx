import Link from "next/link";
import { AcessosTime } from "@/components/AcessosTime";
import { agenteAtual, supabaseServidor } from "@/lib/supabase/server";

const ITENS = [
  { href: "/painel", rotulo: "Painel da gestão", desc: "Faturamento, projeção, semáforo do time", gestor: true },
  { href: "/metas", rotulo: "Metas", desc: "Base, desafio e superação · funil reverso", gestor: true },
  { href: "/receita", rotulo: "💰 Inteligência de Receita", desc: "As 7 perguntas: vendido, recebido, a receber, aberto, previsão, riscos e ações", gestor: true },
  { href: "/relatorio", rotulo: "📊 Relatório semanal", desc: "Resumo executivo do agente CEO para a reunião de segunda", gestor: true },
  { href: "/prospeccao", rotulo: "🔎 Prospecção ativa", desc: "Agente de inteligência de mercado: novas oportunidades com contexto e contato" },
  { href: "/pipeline", rotulo: "Pipeline", desc: "Espelho do RD Station" },
  { href: "/recebimentos", rotulo: "Recebimentos", desc: "Contratos ganhos a receber · marcar pagamento" },
  { href: "/time", rotulo: "Quem faz o quê", desc: "Atribuições, divisão do comercial e quem atende cada oportunidade" },
];
const EM_BREVE = [
  ["Agenda e alertas", "Fase 2"], ["Carteira de clientes", "Fase 2"], ["Fila de leads", "Fase 2"], ["Modo TV", "Fase 2"],
  ["Ritos de gestão", "Fase 3"], ["Curador Sancho Corporativo", "Fase 4"], ["Onboarding", "Fase 4"], ["Indicadores mensais", "Fase 5"],
];

export default async function Mais() {
  const eu = (await agenteAtual())!;
  const sb = await supabaseServidor();
  const { data: time } = eu.papel === "gestor"
    ? await sb.from("agentes").select("id, nome, email, auth_user_id").eq("ativo", true).order("nome")
    : { data: null };
  return (
    <div className="space-y-4">
      <h1 className="titulo text-3xl">Mais</h1>
      <ul className="space-y-2">
        {ITENS.filter((i) => !i.gestor || eu.papel === "gestor").map((i) => (
          <li key={i.href}><Link href={i.href} className="block rounded-2xl bg-superficie border border-borda p-4"><b>{i.rotulo}</b><span className="block text-sm text-suave">{i.desc}</span></Link></li>
        ))}
      </ul>
      {time && <AcessosTime agentes={time.map((a) => ({ id: a.id, nome: a.nome, email: a.email, temAcesso: !!a.auth_user_id }))} />}
      <h2 className="titulo text-lg text-suave pt-2">Em construção</h2>
      <ul className="grid grid-cols-2 gap-2">
        {EM_BREVE.map(([r, f]) => <li key={r} className="rounded-xl border border-dashed border-borda p-3 text-sm">{r}<span className="block text-xs text-suave">{f}</span></li>)}
      </ul>
      <form action="/sair" method="post" className="pt-4 text-center">
        <p className="text-sm text-suave">{eu.nome} · {eu.papel}</p>
        <button className="mt-2 text-sm underline">Sair</button>
      </form>
    </div>
  );
}
