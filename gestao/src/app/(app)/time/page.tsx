import { supabaseServidor } from "@/lib/supabase/server";

type Pessoa = { agente: string; cargo: string; frente: string; resumo: string; atribuicoes: string[]; indicadores: string };
type Atribuicoes = { lema?: string; pessoas: Pessoa[]; divisao: [string, string][] };
type Regra = { quando: string; vai_para: string };

/** Quem faz o quê na Sancho: estrutura de atribuições definida pela gestão (editável em configuracoes). */
export default async function Time() {
  const sb = await supabaseServidor();
  const { data } = await sb.from("configuracoes").select("chave, valor").in("chave", ["atribuicoes", "regras_distribuicao"]);
  const at = data?.find((d) => d.chave === "atribuicoes")?.valor as Atribuicoes | undefined;
  const regras = (data?.find((d) => d.chave === "regras_distribuicao")?.valor ?? []) as Regra[];
  if (!at) return <p className="text-suave">Estrutura de atribuições ainda não cadastrada.</p>;
  const cor: Record<string, string> = { Wladson: "bg-texto text-white", "Jéssica": "bg-marca/20", Raquel: "bg-farol-verde/15" };

  return (
    <div className="space-y-5">
      <header>
        <h1 className="titulo text-3xl">Quem faz o quê</h1>
        <p className="text-sm text-suave">{at.lema ?? "Estrutura de atribuições da Sancho"}</p>
      </header>

      <div className="grid gap-3 md:grid-cols-3">
        {at.pessoas.map((p) => (
          <section key={p.agente} className="rounded-2xl bg-superficie border border-borda p-4">
            <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ${cor[p.agente] ?? "bg-fundo"}`}>{p.frente}</span>
            <h2 className="mt-2 text-lg font-bold leading-tight">{p.agente === "Wladson" ? "Wladson Sidney" : p.agente}</h2>
            <p className="text-sm text-suave">{p.cargo}</p>
            <p className="mt-3 text-sm font-medium">{p.resumo}</p>
            <details className="mt-3">
              <summary className="cursor-pointer text-sm text-marca-escura font-medium">Atribuições ({p.atribuicoes.length})</summary>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">{p.atribuicoes.map((a) => <li key={a}>{a}</li>)}</ul>
            </details>
            <p className="mt-3 text-xs text-suave"><b className="text-texto">Indicadores:</b> {p.indicadores}</p>
          </section>
        ))}
      </div>

      <section className="rounded-2xl bg-superficie border border-borda p-4">
        <h2 className="titulo text-lg">Divisão do comercial</h2>
        <table className="mt-2 w-full text-sm">
          <tbody>
            {at.divisao.map(([atividade, quem]) => (
              <tr key={atividade} className="border-t border-borda first:border-0">
                <td className="py-2 pr-3">{atividade}</td>
                <td className="py-2 text-right font-semibold whitespace-nowrap">{quem}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      {regras.length > 0 && (
        <section className="rounded-2xl bg-superficie border border-borda p-4">
          <h2 className="titulo text-lg">Chegou uma oportunidade: quem atende?</h2>
          <ol className="mt-2 space-y-2 text-sm">
            {regras.map((r, i) => (
              <li key={i} className="flex justify-between gap-3">
                <span><span className="text-suave">{i + 1}.</span> {r.quando}</span>
                <b className="whitespace-nowrap">{r.vai_para === "dono" ? "Dono do cliente" : r.vai_para}</b>
              </li>
            ))}
          </ol>
          <p className="mt-2 text-xs text-suave">A regra de cima vale primeiro: cliente da carteira sempre volta para o seu dono.</p>
        </section>
      )}
    </div>
  );
}
