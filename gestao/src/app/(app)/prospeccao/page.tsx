import Link from "next/link";
import { BuscaInteligencia } from "@/components/BuscaInteligencia";
import { BuscaOrganica } from "@/components/BuscaOrganica";
import { CartaoProspeccao, type Prospeccao } from "@/components/CartaoProspeccao";
import { agenteAtual, ehSupervisao, supabaseServidor } from "@/lib/supabase/server";

const FILTROS = [["nova", "Novas"], ["abordando", "Abordando"], ["virou_negociacao", "Viraram negociação"], ["descartada", "Descartadas"]] as const;

export default async function Prospeccao({ searchParams }: { searchParams: Promise<{ status?: string; ocasiao?: string; segmento?: string }> }) {
  const sp = await searchParams;
  const status = FILTROS.some(([s]) => s === sp.status) ? sp.status! : "nova";
  const eu = (await agenteAtual())!;
  const sb = await supabaseServidor();
  let q = sb.from("prospeccoes_sugeridas")
    .select("id, empresa, segmento, cidade, contexto, por_que_sancho, talentos_sugeridos, servico_sugerido, decisor_cargo, decisor_nome, decisor_perfil_url, contato_publico, abordagem, fontes, status, criada_em, agente_id")
    .eq("status", status).order("criada_em", { ascending: false }).limit(60);
  if (!ehSupervisao(eu.papel)) q = q.eq("agente_id", eu.id);
  const [{ data }, { data: tals }] = await Promise.all([q, sb.from("talentos").select("nome").eq("ativo", true).order("nome")]);
  const lista = (data ?? []) as unknown as Prospeccao[];

  return (
    <div className="space-y-5">
      <header>
        <h1 className="titulo text-3xl">Prospecção ativa</h1>
        <p className="text-sm text-suave">Ache empresas com motivo para contratar agora. Tocar em &quot;Vou abordar&quot; conta como empresa mapeada e decisor identificado nas suas metas.</p>
      </header>
      <BuscaOrganica talentos={(tals ?? []).map((t) => t.nome)} ocasiao={sp.ocasiao?.slice(0, 80)} segmento={sp.segmento?.slice(0, 80)} />
      {/* Agente com IA (pago): aparece só quando a chave da API do Claude estiver configurada no servidor */}
      {process.env.ANTHROPIC_API_KEY && <BuscaInteligencia talentos={(tals ?? []).map((t) => t.nome)} />}
      <nav className="flex gap-2 overflow-x-auto -mx-4 px-4">
        {FILTROS.map(([s, r]) => (
          <Link key={s} href={`/prospeccao?status=${s}`} className={`whitespace-nowrap rounded-full border px-3 py-1.5 text-sm ${status === s ? "bg-texto text-white border-texto" : "border-borda bg-superficie"}`}>{r}</Link>
        ))}
      </nav>
      <div className="grid gap-3 md:grid-cols-2">
        {lista.map((p) => <CartaoProspeccao key={p.id} p={p} />)}
      </div>
      {lista.length === 0 && <p className="text-center text-sm text-suave">Nada por aqui ainda. Use a busca acima para encontrar oportunidades.</p>}
      <p className="text-center text-[11px] text-suave">Só dados profissionais públicos, sempre com a fonte. Confira as informações antes do contato.</p>
    </div>
  );
}
