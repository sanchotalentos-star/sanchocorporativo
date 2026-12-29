"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { agenteAtual, supabaseServidor } from "@/lib/supabase/server";
import { casarNome, ItemVoz } from "@/lib/voz";

export type ResultadoVoz = { ok: true; gravados: number; avisos: string[] } | { ok: false; erro: string };

/** Grava os itens conferidos na tela /voz (vindos do artefato de voz do Claude). */
export async function registrarVoz(entrada: unknown): Promise<ResultadoVoz> {
  const eu = await agenteAtual();
  if (!eu) return { ok: false, erro: "Sessão expirada. Entre de novo." };
  const p = z.array(ItemVoz).min(1).max(40).safeParse(entrada);
  if (!p.success) return { ok: false, erro: "Itens inválidos." };
  const itens = p.data;
  const sb = await supabaseServidor();
  const [{ data: clientes }, { data: agentes }, { data: talentos }] = await Promise.all([
    sb.from("clientes").select("id, nome, dono_agente_id"),
    sb.from("agentes").select("id, nome").eq("ativo", true),
    sb.from("talentos").select("id, nome"),
  ]);
  const cl = (clientes ?? []) as { id: string; nome: string; dono_agente_id: string | null }[];
  const ag = (agentes ?? []) as { id: string; nome: string }[];
  const ta = (talentos ?? []) as { id: string; nome: string }[];
  const avisos: string[] = [];
  let gravados = 0;

  // A ata (rito) vem primeiro: os planos do mesmo envio ficam ligados à reunião.
  let reuniaoId: string | null = null;
  for (const it of itens) {
    if (it.t !== "ata") continue;
    if (eu.papel !== "gestor") { avisos.push("A ata do rito só é gravada pela gestão; os demais itens foram salvos."); continue; }
    const hoje = new Date(Date.now() - 3 * 3600000).toISOString().slice(0, 10);
    const { data, error } = await sb.from("reunioes").insert({ tipo: it.rito, data: it.data ?? hoje, conduzida_por: eu.id, ata: it.texto, encerrada: true }).select("id").single();
    if (error) avisos.push("Não foi possível gravar a ata.");
    else { reuniaoId = data.id; gravados++; }
  }

  for (const it of itens) {
    if (it.t === "atividade") {
      const c = casarNome(it.cliente, cl);
      const resultado = [!c && it.cliente ? `Cliente: ${it.cliente}` : null, it.resultado].filter(Boolean).join(" · ") || null;
      const { error } = await sb.from("atividades").insert({
        agente_id: eu.id, tipo: it.tipo, cliente_id: c?.id ?? null, resultado,
        proximo_passo: it.proximo_passo, proximo_passo_em: it.proximo_passo_em,
        no_prazo: it.tipo === "entrega_realizada" && typeof it.no_prazo === "boolean" ? it.no_prazo : null, fonte: "manual",
      });
      if (error) avisos.push(`Atividade não salva (${it.tipo}).`); else gravados++;
      if (!c && it.cliente) avisos.push(`"${it.cliente}" não está na carteira; ficou anotado na atividade.`);
    } else if (it.t === "lead") {
      const c = casarNome(it.empresa, cl);
      const t = casarNome(it.talento, ta);
      const { error } = await sb.from("leads_entrada").insert({
        canal: it.canal ?? "voz", nome_contato: it.contato, empresa: it.empresa, descricao: [it.interesse, !t && it.talento ? `Talento: ${it.talento}` : null].filter(Boolean).join(" · ") || null,
        talento_interesse_id: t?.id ?? null, cliente_id: c?.id ?? null,
        agente_sugerido_id: c?.dono_agente_id ?? null, regra: c?.dono_agente_id ? "dono_rd" : "manual",
      });
      if (error) avisos.push(`Lead não salvo (${it.empresa ?? it.contato ?? "sem nome"}).`); else gravados++;
    } else if (it.t === "plano") {
      const r = casarNome(it.responsavel, ag);
      const { error } = await sb.from("planos_acao").insert({ reuniao_id: reuniaoId, tema: it.tema, acao: it.acao, responsavel_id: r?.id ?? null, prazo: it.prazo });
      if (error) avisos.push(`Plano de ação não salvo: ${it.acao.slice(0, 40)}`); else gravados++;
      if (!r && it.responsavel) avisos.push(`Responsável "${it.responsavel}" não encontrado; o plano ficou sem responsável.`);
    }
  }
  await sb.from("audit_log").insert({ entidade: "entrada_voz", acao: "registrar", diff: { itens: itens.length, gravados }, usuario_id: eu.id });
  revalidatePath("/hoje"); revalidatePath("/relatorio");
  return { ok: true, gravados, avisos };
}
