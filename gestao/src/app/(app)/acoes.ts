"use server";
import { revalidatePath } from "next/cache";
import { agenteAtual, supabaseServidor } from "@/lib/supabase/server";

const TIPOS_ATIVIDADE = [
  "ligacao", "ligacao_efetiva", "whatsapp", "email", "followup", "reuniao_agendada",
  "reuniao_realizada", "briefing", "indicacao_solicitada", "indicacao_recebida", "cliente_reativado",
  // prospecção ativa
  "empresa_mapeada", "decisor_identificado", "portfolio_enviado", "data_reservada", "evento_networking",
  // entregas dos agenciados
  "roteiro_enviado", "gravacao_realizada", "entrega_realizada", "conteudo_publicado", "pos_venda",
] as const;

export type ResultadoAcao = { ok: true } | { ok: false; erro: string };

export async function lancarAtividade(entrada: {
  tipo: string;
  clienteId?: string | null;
  resultado?: string | null;
  proximoPasso?: string | null;
  proximoPassoEm?: string | null;
  noPrazo?: boolean | null;
}): Promise<ResultadoAcao> {
  const agente = await agenteAtual();
  if (!agente) return { ok: false, erro: "Sessão expirada. Entre de novo." };
  if (!(TIPOS_ATIVIDADE as readonly string[]).includes(entrada.tipo)) return { ok: false, erro: "Tipo inválido." };
  const sb = await supabaseServidor();
  const { error } = await sb.from("atividades").insert({
    agente_id: agente.id,
    tipo: entrada.tipo,
    cliente_id: entrada.clienteId || null,
    resultado: entrada.resultado?.trim() || null,
    proximo_passo: entrada.proximoPasso?.trim() || null,
    proximo_passo_em: entrada.proximoPassoEm || null,
    no_prazo: entrada.tipo === "entrega_realizada" && typeof entrada.noPrazo === "boolean" ? entrada.noPrazo : null,
    fonte: "manual",
  });
  if (error) return { ok: false, erro: "Não foi possível salvar. Tente de novo." };
  revalidatePath("/hoje");
  return { ok: true };
}

export async function desfazerUltima(): Promise<ResultadoAcao> {
  const agente = await agenteAtual();
  if (!agente) return { ok: false, erro: "Sessão expirada." };
  const sb = await supabaseServidor();
  const { data } = await sb.from("atividades").select("id").eq("agente_id", agente.id).eq("fonte", "manual")
    .gte("criada_em", new Date(Date.now() - 10 * 60000).toISOString()).order("criada_em", { ascending: false }).limit(1).maybeSingle();
  if (!data) return { ok: false, erro: "Nada para desfazer." };
  await sb.from("atividades").delete().eq("id", data.id);
  revalidatePath("/hoje");
  return { ok: true };
}
