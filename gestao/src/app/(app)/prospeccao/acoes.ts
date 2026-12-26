"use server";
import { revalidatePath } from "next/cache";
import { buscarOportunidades, ErroInteligencia, type FiltrosBusca } from "@/lib/inteligencia";
import { agenteAtual, supabaseServidor } from "@/lib/supabase/server";

const limpa = (s: unknown, max = 120) => String(s ?? "").trim().slice(0, max);

export async function buscar(f: FiltrosBusca): Promise<{ ok: true; qtd: number } | { ok: false; erro: string }> {
  const eu = await agenteAtual();
  if (!eu) return { ok: false, erro: "Sessão expirada. Entre de novo." };
  const filtros: FiltrosBusca = {
    servico: limpa(f.servico), segmento: limpa(f.segmento), regiao: limpa(f.regiao) || "Fortaleza e Ceará",
    ocasiao: limpa(f.ocasiao), talento: limpa(f.talento) || undefined, quantidade: 6,
  };
  const sb = await supabaseServidor();
  const [{ data: tals }, { data: servs }, { data: clis }] = await Promise.all([
    sb.from("talentos").select("id, nome, area_principal, tags").eq("ativo", true).order("nome"),
    sb.from("talento_servicos").select("talento_id, servico"),
    sb.from("clientes").select("nome").order("nome").limit(400),
  ]);
  const servPorTalento = new Map<string, string[]>();
  (servs ?? []).forEach((s) => servPorTalento.set(s.talento_id, [...(servPorTalento.get(s.talento_id) ?? []), String(s.servico).replace(/_/g, " ")]));
  const talentos = (tals ?? []).map((t) => ({ nome: t.nome, area: t.area_principal, tags: t.tags, servicos: servPorTalento.get(t.id) ?? [] }));

  try {
    const ops = await buscarOportunidades(filtros, talentos, (clis ?? []).map((c) => c.nome));
    if (!ops.length) return { ok: false, erro: "Nenhuma oportunidade encontrada com esses filtros. Tente ampliar a região ou a ocasião." };
    const { error } = await sb.from("prospeccoes_sugeridas").insert(ops.map((o) => ({ ...o, agente_id: eu.id, busca: filtros })));
    if (error) return { ok: false, erro: "Encontrei oportunidades, mas não consegui salvar. Tente de novo." };
    revalidatePath("/prospeccao");
    return { ok: true, qtd: ops.length };
  } catch (e) {
    if (e instanceof ErroInteligencia) return { ok: false, erro: e.message };
    console.error("inteligencia", e);
    return { ok: false, erro: "A pesquisa falhou. Tente de novo em instantes." };
  }
}

/** Abordar: marca a sugestão e registra as atividades de prospecção (contam nas metas). */
export async function mudarStatus(id: string, status: "abordando" | "descartada" | "virou_negociacao"): Promise<{ ok: boolean }> {
  const eu = await agenteAtual();
  if (!eu) return { ok: false };
  const sb = await supabaseServidor();
  const { data: p } = await sb.from("prospeccoes_sugeridas").select("id, agente_id, status, empresa, decisor_cargo, decisor_nome").eq("id", id).maybeSingle();
  if (!p) return { ok: false };
  await sb.from("prospeccoes_sugeridas").update({ status, atualizada_em: new Date().toISOString() }).eq("id", id);
  if (status === "abordando" && p.status === "nova") {
    const resultado = `Prospecção: ${p.empresa}`;
    const ativ = [{ agente_id: eu.id, tipo: "empresa_mapeada", resultado, fonte: "manual" }];
    if (p.decisor_nome || p.decisor_cargo) ativ.push({ agente_id: eu.id, tipo: "decisor_identificado", resultado: `${resultado} · ${p.decisor_nome || p.decisor_cargo}`, fonte: "manual" });
    await sb.from("atividades").insert(ativ);
  }
  revalidatePath("/prospeccao");
  revalidatePath("/hoje");
  return { ok: true };
}
