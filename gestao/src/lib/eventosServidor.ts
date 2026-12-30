import type { SupabaseClient } from "@supabase/supabase-js";
import { montarCalendario, type EventoMercado, type ItemCalendario } from "./eventos";

export type Acompanhamento = { evento_id: string; edicao: string; status: "prospectado" | "pulado"; agente_id: string };

export async function carregarCalendario(sb: SupabaseClient, hoje: string, meses = 12) {
  const [{ data: ev }, { data: ac }] = await Promise.all([
    sb.from("eventos_mercado").select("*").eq("ativo", true),
    sb.from("eventos_acompanhamento").select("evento_id, edicao, status, agente_id").gte("edicao", hoje.slice(0, 4) + "-01-01"),
  ]);
  const cal: ItemCalendario[] = montarCalendario((ev ?? []) as EventoMercado[], hoje, meses);
  return { cal, acompanhamentos: (ac ?? []) as Acompanhamento[] };
}

export const chaveEdicao = (eventoId: string, edicao: string) => `${eventoId}|${edicao}`;

/** Texto curto do evento para usar como "ocasião" na busca de empresas. */
export const ocasiaoDe = (nome: string) => nome.replace(/\s*\(.*?\)\s*/g, " ").trim();
