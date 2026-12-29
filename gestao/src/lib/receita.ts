import type { SupabaseClient } from "@supabase/supabase-js";

export type Acao = { id: string; rd_id: string; nome: string; cliente: string | null; agente: string | null; vertical: string; valor: number; etapa: string | null; motivo: string; dias_na_etapa: number };
export type ItemReceber = { id: string; rd_id: string; nome: string; cliente: string | null; agente: string | null; vertical: string; valor: number; saldo: number; fechada_em: string };
export type Receita = {
  periodo: { inicio: string; fim: string };
  vendido: { total: number; qtd: number; por_vertical: Record<string, number> };
  recebido: { total: number; por_vertical: Record<string, number> };
  a_receber: { total: number; qtd: number; desde: string; itens: ItemReceber[] };
  aberto: { total: number; ponderado: number; qtd: number; sem_valor: number; por_vertical: Record<string, { total: number; ponderado: number }> };
  previsao: { d30: number; d60: number; d90: number; com_data_rd: number; estimadas: number };
  escapando: {
    paradas: { qtd: number; valor: number }; proposta_sem_retorno: { qtd: number; valor: number };
    previsao_vencida: { qtd: number; valor: number }; sem_valor: number;
    perdidas: { qtd: number; valor: number; motivos: Record<string, number> };
  };
  acoes: Acao[];
};

export async function carregarReceita(sb: SupabaseClient, inicio: string, fim: string, agenteId?: string): Promise<Receita> {
  const { data, error } = await sb.rpc("inteligencia_receita", { p_inicio: inicio, p_fim: fim, p_agente: agenteId ?? null });
  if (error) throw error;
  return data as Receita;
}

export const NOME_VERTICAL: Record<string, string> = { talentos: "Sancho Talentos", experiencias: "Sancho Experiências & Eventos", conexoes: "Sancho Conexões" };
export const VERTICAIS = ["talentos", "experiencias", "conexoes"] as const;

export const MOTIVO: Record<string, { rotulo: string; acao: string }> = {
  previsao_vencida: { rotulo: "Previsão vencida", acao: "Atualizar a previsão no RD ou marcar como ganha/perdida" },
  proposta_sem_retorno: { rotulo: "Proposta sem retorno", acao: "Fazer follow-up da proposta hoje" },
  parada: { rotulo: "Parada", acao: "Retomar o contato e atualizar a etapa no RD" },
  sem_valor: { rotulo: "Sem valor", acao: "Preencher o valor da proposta no RD" },
};

export const linkRD = (rdId: string) => `https://crm.rdstation.com/app/deals/${rdId}`;
