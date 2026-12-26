import type { SupabaseClient } from "@supabase/supabase-js";
import { atingimento, farol, ritmo, type Farol } from "./farol";
import { periodo as calcPeriodo, type Periodo } from "./periodo";

export type LinhaMeta = {
  agenteId: string | null;
  metrica: string;
  nome: string;
  grupo: string;
  unidade: string;
  base: number;
  desafio: number | null;
  superacao: number | null;
  realizado: number;
  pctFinal: number | null;         // realizado / base (período inteiro)
  farolRitmo: Farol;               // comparado ao esperado até hoje
  falta: number;
  porDia: number;
  nivel: "superacao" | "desafio" | "base" | null; // nível já atingido
  proximoAlvo: { nivel: "base" | "desafio" | "superacao"; valor: number } | null;
  direcao: "maior_melhor" | "menor_melhor"; // menor_melhor: ciclo de venda, negociações paradas…
  acumula: boolean;                          // soma no período (sim) ou taxa/foto do momento (não)
};

export type Realizado = Map<string, Map<string, number>>; // agente → métrica → valor

export async function carregarRealizado(sb: SupabaseClient, inicio: string, fim: string): Promise<Realizado> {
  const { data, error } = await sb.rpc("realizado", { p_inicio: inicio, p_fim: fim });
  if (error) throw error;
  const m: Realizado = new Map();
  for (const r of (data ?? []) as { agente_id: string; metrica: string; valor: number }[]) {
    const k = r.agente_id ?? "sem_agente";
    if (!m.has(k)) m.set(k, new Map());
    m.get(k)!.set(r.metrica, Number(r.valor));
  }
  return m;
}

/** Soma do time (para a meta coletiva). Ticket médio é recalculado. */
export function somaTime(r: Realizado): Map<string, number> {
  const t = new Map<string, number>();
  for (const porMetrica of r.values()) for (const [k, v] of porMetrica) if (k !== "ticket_medio") t.set(k, (t.get(k) ?? 0) + v);
  const c = t.get("contratos") ?? 0;
  t.set("ticket_medio", c ? (t.get("faturamento") ?? 0) / c : 0);
  return t;
}

export async function carregarMetas(sb: SupabaseClient, tipo: "semana" | "mes", hoje?: string) {
  const p: Periodo = calcPeriodo(tipo, hoje);
  const [{ data: metas, error }, { data: metricas }, realizado, { data: conf }, { data: ags }] = await Promise.all([
    sb.from("metas").select("agente_id, metrica, valor_base, valor_desafio, valor_superacao").eq("periodo", tipo).eq("inicio", p.inicio),
    sb.from("metricas").select("codigo, nome, grupo, unidade, ordem, direcao, acumula").order("ordem"),
    carregarRealizado(sb, p.inicio, p.fim),
    sb.from("configuracoes").select("valor").eq("chave", "metricas_por_agente").maybeSingle(),
    sb.from("agentes").select("id, rd_nome_agente"),
  ]);
  // indicadores escolhidos pela gestão para cada agente: metas fora da lista não aparecem
  const porAgente = (conf?.valor ?? {}) as Record<string, { semana?: string[]; mes?: string[] }>;
  const rdNomePorId = new Map((ags ?? []).map((a) => [a.id as string, a.rd_nome_agente as string | null]));
  const permitido = (agenteId: string | null, metrica: string) => {
    if (!agenteId) return true;
    const lista = porAgente[rdNomePorId.get(agenteId) ?? ""]?.[tipo];
    return !lista || lista.includes(metrica);
  };
  if (error) throw error;
  const info = new Map((metricas ?? []).map((m) => [m.codigo, m]));
  const time = somaTime(realizado);

  const linhas: LinhaMeta[] = (metas ?? []).filter((m) => permitido(m.agente_id, m.metrica)).map((m) => {
    const real = m.agente_id ? realizado.get(m.agente_id)?.get(m.metrica) ?? 0 : time.get(m.metrica) ?? 0;
    const base = Number(m.valor_base);
    const desafio = m.valor_desafio === null ? null : Number(m.valor_desafio);
    const superacao = m.valor_superacao === null ? null : Number(m.valor_superacao);
    const i = info.get(m.metrica);
    const menor = i?.direcao === "menor_melhor";
    const acumula = i?.acumula !== false;
    const r = ritmo(real, base, p.uteisPassados, p.uteisTotais);
    // quanto menor, melhor: atingir = ficar abaixo do limite; taxas não usam ritmo diário
    const bate = (alvo: number | null) => alvo !== null && (menor ? real <= alvo : real >= alvo);
    const nivel = bate(superacao) ? "superacao" : bate(desafio) ? "desafio" : bate(base) ? "base" : null;
    const farolLinha: Farol = menor ? farol(atingimento(real, base, true)) : acumula ? r.farol : farol(atingimento(real, base));
    const proximoAlvo =
      nivel === null ? { nivel: "base" as const, valor: base }
      : nivel === "base" && desafio !== null ? { nivel: "desafio" as const, valor: desafio }
      : nivel === "desafio" && superacao !== null ? { nivel: "superacao" as const, valor: superacao }
      : null;
    return {
      agenteId: m.agente_id, metrica: m.metrica, nome: i?.nome ?? m.metrica, grupo: i?.grupo ?? "", unidade: i?.unidade ?? "quantidade",
      base, desafio, superacao, realizado: real, pctFinal: atingimento(real, base, menor), farolRitmo: farolLinha,
      falta: menor ? Math.max(0, real - base) : Math.max(0, base - real), porDia: acumula && !menor ? r.porDiaNecessario : 0,
      nivel, proximoAlvo, direcao: menor ? "menor_melhor" : "maior_melhor", acumula,
    };
  });
  linhas.sort((a, b) => (info.get(a.metrica)?.ordem ?? 0) - (info.get(b.metrica)?.ordem ?? 0));
  return { periodo: p, linhas, realizado, time };
}

export { farol };
