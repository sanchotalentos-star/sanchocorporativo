import { MarcarRecebido } from "@/components/MarcarRecebido";
import { brl } from "@/lib/farol";
import { hojeISO, inicioMes } from "@/lib/periodo";
import { carregarReceita, linkRD, NOME_VERTICAL } from "@/lib/receita";
import { supabaseServidor } from "@/lib/supabase/server";

/** A receber: contratos ganhos ainda não (totalmente) recebidos. A Jéssica marca aqui. */
export default async function Recebimentos() {
  const sb = await supabaseServidor();
  const hoje = hojeISO();
  const [r, { data: ultimos }] = await Promise.all([
    carregarReceita(sb, inicioMes(hoje), hoje),
    sb.from("recebimentos").select("id, valor, recebido_em, oportunidades(nome, clientes(nome))").order("recebido_em", { ascending: false }).limit(15),
  ]);
  type Ult = { id: string; valor: number; recebido_em: string; oportunidades: { nome: string; clientes: { nome: string } | null } | null };
  return (
    <div className="space-y-5">
      <header>
        <h1 className="titulo text-3xl">Recebimentos</h1>
        <p className="text-sm text-suave">Contratos ganhos a receber: <b className="text-texto">{brl(r.a_receber.total)}</b> em {r.a_receber.qtd} contratos (controle desde {new Date(r.a_receber.desde + "T12:00:00Z").toLocaleDateString("pt-BR")}). Marque quando o pagamento entrar.</p>
      </header>
      <ul className="space-y-2">
        {r.a_receber.itens.map((i) => (
          <li key={i.id} className="rounded-2xl border border-borda bg-superficie p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <a href={linkRD(i.rd_id)} target="_blank" rel="noreferrer" className="font-semibold hover:underline">{i.cliente ?? i.nome}</a>
                <p className="text-xs text-suave">{i.nome} · {i.agente ?? "—"} · {NOME_VERTICAL[i.vertical] ?? i.vertical} · fechado em {new Date(i.fechada_em).toLocaleDateString("pt-BR")}</p>
              </div>
              <div className="text-right">
                <p className="font-bold tabular-nums">{brl(Number(i.saldo))}</p>
                {Number(i.saldo) < Number(i.valor) && <p className="text-[11px] text-suave">de {brl(Number(i.valor))}</p>}
              </div>
            </div>
            <div className="mt-2"><MarcarRecebido oportunidadeId={i.id} saldo={Number(i.saldo)} /></div>
          </li>
        ))}
        {r.a_receber.itens.length === 0 && <li className="text-center text-sm text-suave">Nada a receber. 🎉</li>}
      </ul>
      {(ultimos ?? []).length > 0 && (
        <section>
          <h2 className="titulo text-lg">Últimos recebimentos</h2>
          <ul className="mt-2 divide-y divide-borda rounded-2xl border border-borda bg-superficie text-sm">
            {((ultimos ?? []) as unknown as Ult[]).map((u) => (
              <li key={u.id} className="flex justify-between gap-2 px-4 py-2">
                <span>{u.oportunidades?.clientes?.nome ?? u.oportunidades?.nome}</span>
                <span className="tabular-nums">{brl(Number(u.valor))} · {new Date(u.recebido_em + "T12:00:00Z").toLocaleDateString("pt-BR")}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
