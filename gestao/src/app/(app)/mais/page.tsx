import Link from "next/link";
import { agenteAtual } from "@/lib/supabase/server";

const ITENS = [
  { href: "/painel", rotulo: "Painel da gestão", desc: "Faturamento, projeção, semáforo do time", gestor: true },
  { href: "/metas", rotulo: "Metas", desc: "Base, desafio e superação · funil reverso", gestor: true },
  { href: "/pipeline", rotulo: "Pipeline", desc: "Espelho do RD Station" },
];
const EM_BREVE = [
  ["Agenda e alertas", "Fase 2"], ["Carteira de clientes", "Fase 2"], ["Fila de leads", "Fase 2"], ["Modo TV", "Fase 2"],
  ["Ritos de gestão", "Fase 3"], ["Curador Sancho Corporativo", "Fase 4"], ["Onboarding", "Fase 4"], ["Indicadores mensais", "Fase 5"],
];

export default async function Mais() {
  const eu = (await agenteAtual())!;
  return (
    <div className="space-y-4">
      <h1 className="titulo text-3xl">Mais</h1>
      <ul className="space-y-2">
        {ITENS.filter((i) => !i.gestor || eu.papel === "gestor").map((i) => (
          <li key={i.href}><Link href={i.href} className="block rounded-2xl bg-superficie border border-borda p-4"><b>{i.rotulo}</b><span className="block text-sm text-suave">{i.desc}</span></Link></li>
        ))}
      </ul>
      <h2 className="titulo text-lg text-suave pt-2">Em construção</h2>
      <ul className="grid grid-cols-2 gap-2">
        {EM_BREVE.map(([r, f]) => <li key={r} className="rounded-xl border border-dashed border-borda p-3 text-sm">{r}<span className="block text-xs text-suave">{f}</span></li>)}
      </ul>
      <p className="pt-4 text-center text-sm text-suave">{eu.nome} · {eu.papel}</p>
    </div>
  );
}
