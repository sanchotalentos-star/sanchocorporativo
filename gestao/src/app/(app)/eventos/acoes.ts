"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { buscarConsultas, consultasEventos, ehNoticiaDeEvento, type Noticia } from "@/lib/buscaOrganica";
import { agenteAtual, supabaseServidor } from "@/lib/supabase/server";

type R = { ok: true } | { ok: false; erro: string };

/** Marca a edição de um evento como prospectada ou pulada (sai das tarefas do dia). */
export async function marcarEvento(eventoId: string, edicao: string, status: "prospectado" | "pulado", nota?: string): Promise<R> {
  const eu = await agenteAtual();
  if (!eu) return { ok: false, erro: "Sessão expirada." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(edicao) || !["prospectado", "pulado"].includes(status)) return { ok: false, erro: "Dados inválidos." };
  const sb = await supabaseServidor();
  const { error } = await sb.from("eventos_acompanhamento").upsert(
    { evento_id: eventoId, agente_id: eu.id, edicao, status, nota: nota?.trim().slice(0, 500) || null },
    { onConflict: "evento_id,agente_id,edicao" });
  if (error) return { ok: false, erro: "Não foi possível salvar." };
  revalidatePath("/hoje"); revalidatePath("/eventos");
  return { ok: true };
}

export async function desmarcarEvento(eventoId: string, edicao: string): Promise<R> {
  const eu = await agenteAtual();
  if (!eu) return { ok: false, erro: "Sessão expirada." };
  const sb = await supabaseServidor();
  await sb.from("eventos_acompanhamento").delete().eq("evento_id", eventoId).eq("agente_id", eu.id).eq("edicao", edicao);
  revalidatePath("/hoje"); revalidatePath("/eventos");
  return { ok: true };
}

const NovoEvento = z.object({
  nome: z.string().trim().min(3).max(160),
  data_inicio: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  data_fim: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable(),
  local: z.string().trim().max(120).optional().nullable(),
  uf: z.string().trim().length(2).toUpperCase().optional().nullable().or(z.literal("")),
  organizador: z.string().trim().max(160).optional().nullable(),
  publico: z.string().trim().max(300).optional().nullable(),
  categoria: z.enum(["entidade", "corporativo", "regional", "data_profissional", "campanha"]).default("entidade"),
  fonte_url: z.string().trim().url().startsWith("https://").max(1000).optional().nullable().or(z.literal("")),
  antecedencia_dias: z.number().int().min(15).max(365).default(90),
});

/** Inclui no calendário um evento com data marcada (achado nas notícias ou informado pelo time). */
export async function adicionarEvento(entrada: unknown): Promise<R> {
  const eu = await agenteAtual();
  if (!eu) return { ok: false, erro: "Sessão expirada." };
  const p = NovoEvento.safeParse(entrada);
  if (!p.success) return { ok: false, erro: "Confira o nome e a data do evento." };
  const e = p.data;
  if (e.data_fim && e.data_fim < e.data_inicio) return { ok: false, erro: "A data final é antes da inicial." };
  const sb = await supabaseServidor();
  const { error } = await sb.from("eventos_mercado").insert({
    nome: e.nome, categoria: e.categoria, recorrente: false, data_inicio: e.data_inicio, data_fim: e.data_fim || null,
    local: e.local || null, uf: e.uf || null, organizador: e.organizador || null, publico: e.publico || null,
    fonte_url: e.fonte_url || null, antecedencia_dias: e.antecedencia_dias, origem: e.fonte_url ? "noticias" : "manual", criado_por: eu.id,
  });
  if (error) return { ok: false, erro: "Não foi possível incluir." };
  revalidatePath("/eventos"); revalidatePath("/hoje");
  return { ok: true };
}

/** Notícias de eventos anunciados (Google Notícias, gratuito). */
export async function buscarAnunciados(regiao: string): Promise<{ ok: true; noticias: Noticia[] } | { ok: false; erro: string }> {
  const eu = await agenteAtual();
  if (!eu) return { ok: false, erro: "Sessão expirada." };
  const ano = new Date().getFullYear();
  const meses = new Date().getMonth();
  // a partir de setembro, os anúncios já falam do ano seguinte
  const anos = meses >= 8 ? [ano + 1] : [ano];
  const noticias = (await buscarConsultas(anos.flatMap((a) => consultasEventos(regiao.slice(0, 60), a)), 60)).filter((n) => ehNoticiaDeEvento(n.titulo)).slice(0, 30);
  return { ok: true, noticias };
}
