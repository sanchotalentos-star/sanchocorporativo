"use server";
import { revalidatePath } from "next/cache";
import { sincronizarRD } from "@/lib/rd/sincronizar";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { agenteAtual, supabaseServidor } from "@/lib/supabase/server";

export async function sincronizarAgora(): Promise<{ ok: boolean; mensagem: string }> {
  const ag = await agenteAtual();
  if (ag?.papel !== "gestor") return { ok: false, mensagem: "Só a gestão pode sincronizar." };
  if (!process.env.RD_STATION_TOKEN) return { ok: false, mensagem: "RD_STATION_TOKEN não configurado no servidor." };
  const r = await sincronizarRD(supabaseAdmin(), "manual");
  revalidatePath("/", "layout");
  return r.ok
    ? { ok: true, mensagem: `Atualizado: ${r.contagens.negociacoes ?? 0} negociações, ${r.contagens.empresas ?? 0} empresas, ${r.contagens.tarefas ?? 0} tarefas.` }
    : { ok: false, mensagem: `Falhou: ${r.erro.slice(0, 160)}` };
}

/** Edita uma meta direto no Painel (gestor). Base vazia remove a meta. */
export async function salvarMeta(e: {
  agenteId: string | null;
  metrica: string;
  periodo: "semana" | "mes";
  inicio: string;
  base: number | null;
  desafio: number | null;
  superacao: number | null;
}): Promise<{ ok: boolean; erro?: string }> {
  const eu = await agenteAtual();
  if (eu?.papel !== "gestor") return { ok: false, erro: "Só a gestão edita metas." };
  const valido = (n: number | null) => n === null || (Number.isFinite(n) && n >= 0);
  if (![e.base, e.desafio, e.superacao].every(valido)) return { ok: false, erro: "Valores inválidos." };
  const sb = await supabaseServidor();
  const { data: met } = await sb.from("metricas").select("direcao").eq("codigo", e.metrica).maybeSingle();
  const menor = met?.direcao === "menor_melhor"; // ex.: ciclo de venda, negociações paradas
  const fora = (a: number | null, b: number | null) => a !== null && b !== null && (menor ? b > a : b < a);
  if (e.base !== null && (fora(e.base, e.desafio) || fora(e.desafio ?? e.base, e.superacao))) {
    return { ok: false, erro: menor ? "Quanto menor, melhor: use base ≥ desafio ≥ superação." : "Use base ≤ desafio ≤ superação." };
  }
  let del = sb.from("metas").delete().eq("metrica", e.metrica).eq("periodo", e.periodo).eq("inicio", e.inicio);
  del = e.agenteId ? del.eq("agente_id", e.agenteId) : del.is("agente_id", null);
  const { error: errDel } = await del;
  if (errDel) return { ok: false, erro: errDel.message };
  if (e.base !== null) {
    const { error } = await sb.from("metas").insert({
      agente_id: e.agenteId, metrica: e.metrica, periodo: e.periodo, inicio: e.inicio,
      valor_base: e.base, valor_desafio: e.desafio, valor_superacao: e.superacao, definida_por: eu.id,
    });
    if (error) return { ok: false, erro: error.message };
  }
  await sb.from("audit_log").insert({ entidade: "metas", acao: "editar_no_painel", diff: e, usuario_id: eu.id });
  revalidatePath("/", "layout");
  return { ok: true };
}
