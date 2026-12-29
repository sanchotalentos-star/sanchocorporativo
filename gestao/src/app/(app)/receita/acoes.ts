"use server";
import { revalidatePath } from "next/cache";
import { agenteAtual, supabaseServidor } from "@/lib/supabase/server";

/** Meta mensal de faturamento por vertical (gestor). */
export async function salvarMetaVertical(competencia: string, vertical: string, valor: number | null): Promise<{ ok: boolean; erro?: string }> {
  const eu = await agenteAtual();
  if (eu?.papel !== "gestor") return { ok: false, erro: "Só a gestão define metas." };
  if (!/^\d{4}-\d{2}$/.test(competencia) || !["talentos", "experiencias", "conexoes"].includes(vertical)) return { ok: false, erro: "Dados inválidos." };
  if (valor !== null && (!Number.isFinite(valor) || valor < 0)) return { ok: false, erro: "Valor inválido." };
  const sb = await supabaseServidor();
  const { data } = await sb.from("configuracoes").select("valor").eq("chave", "metas_vertical").maybeSingle();
  const atual = (data?.valor ?? {}) as Record<string, Record<string, number>>;
  const mes = { ...(atual[competencia] ?? {}) };
  if (valor === null) delete mes[vertical]; else mes[vertical] = valor;
  const { error } = await sb.from("configuracoes").upsert({ chave: "metas_vertical", valor: { ...atual, [competencia]: mes } });
  if (error) return { ok: false, erro: error.message };
  await sb.from("audit_log").insert({ entidade: "metas_vertical", acao: "editar", diff: { competencia, vertical, valor }, usuario_id: eu.id });
  revalidatePath("/receita");
  return { ok: true };
}

/** Registra um recebimento de contrato ganho (qualquer agente ativo; normalmente a Jéssica). */
export async function marcarRecebido(oportunidadeId: string, valor: number, recebidoEm: string, observacao?: string): Promise<{ ok: boolean; erro?: string }> {
  const eu = await agenteAtual();
  if (!eu) return { ok: false, erro: "Sessão expirada." };
  if (!Number.isFinite(valor) || valor <= 0) return { ok: false, erro: "Informe um valor maior que zero." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(recebidoEm)) return { ok: false, erro: "Data inválida." };
  const sb = await supabaseServidor();
  const { error } = await sb.from("recebimentos").insert({ oportunidade_id: oportunidadeId, valor, recebido_em: recebidoEm, observacao: observacao?.trim() || null, registrado_por: eu.id });
  if (error) return { ok: false, erro: "Não foi possível registrar." };
  await sb.from("audit_log").insert({ entidade: "recebimentos", entidade_id: oportunidadeId, acao: "registrar", diff: { valor, recebidoEm }, usuario_id: eu.id });
  revalidatePath("/recebimentos");
  revalidatePath("/receita");
  return { ok: true };
}
