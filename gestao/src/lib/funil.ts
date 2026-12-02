/**
 * Engenharia reversa do funil: da meta de faturamento às atividades necessárias.
 * Usa as taxas reais do período histórico quando há volume mínimo; senão, as taxas padrão.
 */
export type Taxas = {
  efetividade_ligacao: number;     // ligações efetivas / ligações
  efetiva_para_reuniao: number;    // reuniões agendadas / ligações efetivas
  reuniao_para_proposta: number;   // propostas / reuniões agendadas
  proposta_para_contrato: number;  // contratos / propostas
};

export const TAXAS_PADRAO: Taxas = {
  efetividade_ligacao: 0.3,
  efetiva_para_reuniao: 0.25,
  reuniao_para_proposta: 0.7,
  proposta_para_contrato: 0.3,
};

type Hist = Partial<Record<"ligacoes" | "ligacoes_efetivas" | "reunioes_agendadas" | "propostas" | "contratos" | "faturamento", number>>;

const taxa = (num = 0, den = 0, padrao: number, minimo: number) =>
  den >= minimo && num > 0 ? Math.min(1, num / den) : padrao;

export function taxasHistoricas(h: Hist, padrao: Taxas = TAXAS_PADRAO): Taxas & { fonte: Record<keyof Taxas, "real" | "padrao"> } {
  const t = {
    efetividade_ligacao: taxa(h.ligacoes_efetivas, h.ligacoes, padrao.efetividade_ligacao, 20),
    efetiva_para_reuniao: taxa(h.reunioes_agendadas, h.ligacoes_efetivas, padrao.efetiva_para_reuniao, 10),
    reuniao_para_proposta: taxa(h.propostas, h.reunioes_agendadas, padrao.reuniao_para_proposta, 5),
    proposta_para_contrato: taxa(h.contratos, h.propostas, padrao.proposta_para_contrato, 5),
  };
  const fonte = Object.fromEntries(
    (Object.keys(t) as (keyof Taxas)[]).map((k) => [k, t[k] === padrao[k] ? "padrao" : "real"]),
  ) as Record<keyof Taxas, "real" | "padrao">;
  return { ...t, fonte };
}

export function engenhariaReversa(metaFaturamento: number, ticketMedio: number, t: Taxas, diasUteis = 21) {
  const contratos = Math.ceil(metaFaturamento / Math.max(1, ticketMedio));
  const propostas = Math.ceil(contratos / t.proposta_para_contrato);
  const reunioes = Math.ceil(propostas / t.reuniao_para_proposta);
  const efetivas = Math.ceil(reunioes / t.efetiva_para_reuniao);
  const ligacoes = Math.ceil(efetivas / t.efetividade_ligacao);
  return { contratos, propostas, reunioes, efetivas, ligacoes, ligacoesPorDia: Math.ceil(ligacoes / diasUteis) };
}
