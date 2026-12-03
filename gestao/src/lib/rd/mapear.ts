/**
 * Conversão RD Station CRM (v1) → tabelas do sistema. Funções puras (testáveis).
 * Mapeamento validado na conta da Sancho (dez/2026) — ver docs/MAPEAMENTO_RD.md.
 * IDs de campos e de-paras ficam em configuracoes['mapeamento_rd'] (editável sem deploy).
 */
/* eslint-disable @typescript-eslint/no-explicit-any -- payloads livres da API do RD */
export type Obj = Record<string, any>;
type Origem = "ativo" | "inbound" | "indicacao";

export type MapeamentoRD = {
  campo_agente?: string;        // id do campo "Agente" (negociação, opção)
  campo_agenciado?: string;     // id do campo "Agenciado" (negociação, texto livre)
  campo_data_evento?: string;   // ainda não existe no RD
  origem_por_fonte?: Record<string, Origem>;      // fonte normalizada → origem
  servico_por_produto?: Record<string, string>;   // produto normalizado → tipo_servico
};

export type TalentoRef = { id: string; nome: string; apelidos?: string[] };

export type Contexto = {
  agentePorNomeRD: Map<string, string>; // valor normalizado do campo Agente → agente.id
  agentePorRdUser: Map<string, string>; // fallback: dono (usuário) do RD
  clientePorRd: Map<string, string>;
  talentos: TalentoRef[];
  mapeamento: MapeamentoRD;
};

export const normalizar = (s: string) =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[.]/g, " ").replace(/\s+/g, " ").trim();

// ---------- Serviço (produtos da negociação) ----------
const SERVICOS: [RegExp, string][] = [
  [/mestre|cerim|apresenta|\bmc\b/, "mestre_cerimonias"],
  [/palestra/, "palestra"],
  [/tr[ie]+namento|workshop/, "treinamento"],
  [/s[at]+nd ?up|comedia/, "stand_up"],
  [/pocket|banda|show/, "pocket_show"],
  [/insert|youtube/, "insert_youtube"],
  [/storie/, "stories"],
  [/rede social|post|reels|feed/, "rede_social"],
  [/publi|campanha|influenc/, "publicidade"],
  [/produ[cç]ao de evento|atra[cç]oes/, "producao_evento"],
  [/interven/, "pocket_show"],
  [/grafic/, "outro"],
];

export function servicoDeTexto(v: unknown): string | null {
  if (!v) return null;
  const t = normalizar(String(Array.isArray(v) ? v[0] : v));
  return SERVICOS.find(([re]) => re.test(t))?.[1] ?? null;
}

export function servicoDeProdutos(produtos: Obj[] | undefined, m: MapeamentoRD): string | null {
  for (const p of produtos ?? []) {
    const n = normalizar(p.name ?? "");
    const s = m.servico_por_produto?.[n] ?? servicoDeTexto(n);
    if (s) return s;
  }
  return null;
}

export function linhaDeServico(s: string | null): string | null {
  if (!s) return null;
  if (s === "palestra" || s === "treinamento") return "palestra";
  if (s === "mestre_cerimonias") return "apresentacao";
  if (["publicidade", "insert_youtube", "rede_social", "stories"].includes(s)) return "publicidade";
  if (s === "outro") return null;
  return "intervencao_artistica";
}

// ---------- Origem ----------
export function origemDeFonte(fonte: string | null | undefined, m: MapeamentoRD): string {
  if (!fonte) return "indefinida";
  const n = normalizar(fonte);
  const conf = m.origem_por_fonte?.[n];
  if (conf) return conf;
  if (/indica/.test(n)) return "indicacao";
  if (/prospec|outbound|linkedin|feira/.test(n)) return "ativo";
  if (/site|insta|whats|inbound|organic|e-?mail|telefone|rede|google|buscador|facebook/.test(n)) return "inbound";
  return "indefinida";
}

// ---------- Agenciados (texto livre, vários nomes, apelidos, erros de digitação) ----------
function distancia(a: string, b: string) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}

const PREFIXOS = /^(cmte|comandante|banda|dr|dra|prof)\s+/;

export function casarTalentos(texto: string | null | undefined, talentos: TalentoRef[]): string[] {
  if (!texto) return [];
  const partes = normalizar(texto).split(/\s*(?:,|;|\/|\+|&|\se\s)\s*/).map((p) => p.replace(PREFIXOS, "").trim()).filter(Boolean);
  const idx = talentos.map((t) => ({ id: t.id, nomes: [t.nome, ...(t.apelidos ?? [])].map((n) => normalizar(n).replace(PREFIXOS, "")) }));
  const achados: string[] = [];
  for (const p of partes) {
    // 1) nome ou apelido exato
    let t = idx.find((x) => x.nomes.includes(p));
    // 2) primeiro nome único ("Wladson" → Wladson Sidney)
    if (!t && !p.includes(" ")) {
      const c = idx.filter((x) => x.nomes.some((n) => n.split(" ")[0] === p));
      if (c.length === 1) t = c[0];
    }
    // 3) erro de digitação (até 2 letras em nomes com 8+ letras)
    if (!t && p.length >= 8) t = idx.find((x) => x.nomes.some((n) => distancia(n, p) <= 2));
    if (t && !achados.includes(t.id)) achados.push(t.id);
  }
  return achados;
}

// ---------- Campos personalizados ----------
function valorCampo(deal: Obj, campoId?: string, rotulo?: string): unknown {
  const c = (deal.deal_custom_fields ?? []).find((x: Obj) =>
    campoId ? (x.custom_field_id ?? x.custom_field?.id) === campoId : rotulo && x.custom_field?.label === rotulo,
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

export function agenteDoDeal(d: Obj, ctx: Contexto): string | null {
  const v = valorCampo(d, ctx.mapeamento.campo_agente, "Agente");
  if (v) return ctx.agentePorNomeRD.get(normalizar(String(v))) ?? null;
  const u = d.user?.id ?? d.user_id;
  return u ? ctx.agentePorRdUser.get(String(u)) ?? null : null;
}

export function mapearDeal(d: Obj, ctx: Contexto) {
  const m = ctx.mapeamento;
  const agenciado = valorCampo(d, m.campo_agenciado, "Agenciado");
  const produtos: Obj[] = d.deal_products ?? [];
  // talentos: campo Agenciado + produtos com nome de talento (ex.: "CMTE. Alex Bacana")
  const ids = casarTalentos(agenciado ? String(agenciado) : null, ctx.talentos);
  for (const p of produtos) for (const id of casarTalentos(p.name, ctx.talentos)) if (!ids.includes(id)) ids.push(id);
  const servico = servicoDeProdutos(produtos, m) ?? servicoDeTexto(d.name);
  const orgId = d.organization?.id ?? d.organization?._id ?? null;
  const userId = d.user?.id ?? d.user_id ?? null;
  return {
    rd_id: String(d.id ?? d._id),
    nome: String(d.name ?? "(sem nome)").trim(),
    cliente_id: orgId ? ctx.clientePorRd.get(String(orgId)) ?? null : null,
    agente_id: agenteDoDeal(d, ctx),
    rd_dono_id: userId ? String(userId) : null,
    etapa_rd_id: d.deal_stage?.id ?? d.deal_stage?._id ?? null,
    valor: Number(d.amount_total ?? 0) || 0,
    status: d.win === true ? "ganha" : d.win === false ? "perdida" : "aberta",
    motivo_perda: d.deal_lost_reason?.name ?? null,
    origem: origemDeFonte(d.deal_source?.name, m),
    origem_rd: d.deal_source?.name ?? null,
    talento_id: ids[0] ?? null,
    talentos_ids: ids,
    agenciado_texto: agenciado ? String(agenciado).trim() : null,
    servico,
    linha: linhaDeServico(servico),
    produtos: produtos.map((p) => ({ nome: p.name, preco: p.price, qtd: p.amount, total: p.total })),
    data_evento: paraData(valorCampo(d, m.campo_data_evento)),
    previsao_fechamento: paraData(d.prediction_date),
    fechada_em: d.closed_at ?? null,
    criada_rd_em: d.created_at ?? null,
    atualizada_rd_em: d.updated_at ?? null,
    campos_personalizados: Object.fromEntries((d.deal_custom_fields ?? []).map((c: Obj) => [c.custom_field?.label ?? c.custom_field_id, c.value])),
    raw: d,
    sincronizado_em: new Date().toISOString(),
  };
}

const TIPO_TAREFA: Record<string, string> = {
  call: "ligacao", email: "email", whatsapp: "whatsapp", meeting: "reuniao_realizada",
  visit: "reuniao_realizada", lunch: "reuniao_realizada", task: "followup",
};

export function tipoAtividadeDeTarefa(tipo: string | null | undefined): string {
  return TIPO_TAREFA[String(tipo ?? "").toLowerCase()] ?? "followup";
}
