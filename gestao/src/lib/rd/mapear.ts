/**
 * Conversão RD Station CRM (v1) → tabelas do sistema. Funções puras (testáveis).
 * O mapeamento de campos personalizados e fontes fica em configuracoes['mapeamento_rd'],
 * preenchido após a inspeção da conta e editável sem novo deploy.
 */
/* eslint-disable @typescript-eslint/no-explicit-any -- payloads livres da API do RD */
export type Obj = Record<string, any>;

export type MapeamentoRD = {
  campo_data_evento?: string;   // id do campo personalizado
  campo_agenciado?: string;
  campo_servico?: string;
  origem_por_fonte?: Record<string, "ativo" | "inbound" | "indicacao">; // nome da fonte (minúsculo) → origem
};

export type Contexto = {
  agentePorRdUser: Map<string, string>;
  clientePorRd: Map<string, string>;
  talentoPorNome: Map<string, string>; // nome normalizado → id
  mapeamento: MapeamentoRD;
};

export const normalizar = (s: string) =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();

const SERVICOS: [RegExp, string][] = [
  [/mestre|cerim|apresenta|\bmc\b/, "mestre_cerimonias"],
  [/palestra/, "palestra"],
  [/treinamento|workshop/, "treinamento"],
  [/pocket|show musical/, "pocket_show"],
  [/stand ?up|comedia/, "stand_up"],
  [/insert|youtube/, "insert_youtube"],
  [/storie/, "stories"],
  [/rede social|post|reels|feed/, "rede_social"],
  [/publi|campanha|influenc/, "publicidade"],
];

export function servicoDeTexto(v: unknown): string | null {
  if (!v) return null;
  const t = normalizar(String(Array.isArray(v) ? v[0] : v));
  return SERVICOS.find(([re]) => re.test(t))?.[1] ?? null;
}

export function linhaDeServico(s: string | null): string | null {
  if (!s) return null;
  if (s === "palestra" || s === "treinamento") return "palestra";
  if (s === "mestre_cerimonias") return "apresentacao";
  if (["publicidade", "insert_youtube", "rede_social", "stories"].includes(s)) return "publicidade";
  return "intervencao_artistica";
}

export function origemDeFonte(fonte: string | null | undefined, m: MapeamentoRD): string {
  if (!fonte) return "indefinida";
  const n = normalizar(fonte);
  const conf = m.origem_por_fonte?.[n];
  if (conf) return conf;
  if (/indica/.test(n)) return "indicacao";
  if (/prospec|ativ|outbound|linkedin|liga/.test(n)) return "ativo";
  if (/site|insta|whats|inbound|organic|e-?mail|agenciad|passiv|google|facebook/.test(n)) return "inbound";
  return "indefinida";
}

function valorCampo(deal: Obj, campoId?: string): unknown {
  if (!campoId) return null;
  const c = (deal.deal_custom_fields ?? []).find(
    (x: Obj) => (x.custom_field_id ?? x.custom_field?._id ?? x.custom_field?.id) === campoId,
  );
  const v = c?.value;
  return v === "" || v === undefined ? null : v;
}

/** Datas do RD chegam como ISO ou dd/mm/aaaa. */
export function paraData(v: unknown): string | null {
  if (!v) return null;
  const s = String(v).trim();
  const br = s.match(/^(\d{2})\/(\d{2})\/(\d{4})/);
  if (br) return `${br[3]}-${br[2]}-${br[1]}`;
  const iso = s.match(/^(\d{4}-\d{2}-\d{2})/);
  return iso ? iso[1] : null;
}

export function mapearDeal(d: Obj, ctx: Contexto) {
  const m = ctx.mapeamento;
  const agenciado = valorCampo(d, m.campo_agenciado);
  const talentoId = agenciado ? ctx.talentoPorNome.get(normalizar(String(agenciado))) ?? null : null;
  const servico = servicoDeTexto(valorCampo(d, m.campo_servico)) ?? servicoDeTexto(d.name);
  const userId = d.user?.id ?? d.user_id ?? null;
  const orgId = d.organization?.id ?? d.organization?._id ?? null;
  return {
    rd_id: String(d.id ?? d._id),
    nome: d.name ?? "(sem nome)",
    cliente_id: orgId ? ctx.clientePorRd.get(String(orgId)) ?? null : null,
    agente_id: userId ? ctx.agentePorRdUser.get(String(userId)) ?? null : null,
    rd_dono_id: userId ? String(userId) : null,
    etapa_rd_id: d.deal_stage?.id ?? d.deal_stage?._id ?? null,
    valor: Number(d.amount_total ?? d.amount ?? 0) || 0,
    status: d.win === true ? "ganha" : d.win === false ? "perdida" : "aberta",
    motivo_perda: d.deal_lost_reason?.name ?? null,
    origem: origemDeFonte(d.deal_source?.name, m),
    origem_rd: d.deal_source?.name ?? null,
    talento_id: talentoId,
    servico,
    linha: linhaDeServico(servico),
    data_evento: paraData(valorCampo(d, m.campo_data_evento)),
    previsao_fechamento: paraData(d.prediction_date),
    fechada_em: d.closed_at ?? null,
    criada_rd_em: d.created_at ?? null,
    atualizada_rd_em: d.updated_at ?? null,
    campos_personalizados: Object.fromEntries(
      (d.deal_custom_fields ?? []).map((c: Obj) => [c.custom_field?.label ?? c.custom_field_id, c.value]),
    ),
    raw: d,
    sincronizado_em: new Date().toISOString(),
  };
}

const TIPO_TAREFA: Record<string, string> = {
  call: "ligacao",
  email: "email",
  whatsapp: "whatsapp",
  meeting: "reuniao_realizada",
  visit: "reuniao_realizada",
  lunch: "reuniao_realizada",
  task: "followup",
};

export function tipoAtividadeDeTarefa(tipo: string | null | undefined): string {
  return TIPO_TAREFA[String(tipo ?? "").toLowerCase()] ?? "followup";
}
