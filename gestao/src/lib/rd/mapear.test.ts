import { test } from "node:test";
import assert from "node:assert/strict";
import { casarTalentos, mapearDeal, origemDeFonte, paraData, servicoDeProdutos, servicoDeTexto, tipoAtividadeDeTarefa, type Contexto } from "./mapear";

const talentos = [
  { id: "wlad", nome: "Wladson Sidney" },
  { id: "alex", nome: "Alex Bacana" },
  { id: "alexn", nome: "Alex Nogueira" },
  { id: "athila", nome: "Áthila Mendes" },
  { id: "felipao", nome: "Felipão" },
  { id: "sophy", nome: "Sophy Mitie" },
  { id: "paulo", nome: "Paulo Cavalcante" },
  { id: "luiz", nome: "Luiz Altamir" },
  { id: "ph", nome: "PH Santos" },
];

const ctx: Contexto = {
  agentePorNomeRD: new Map([["jessica", "ag-jessica"], ["raquel", "ag-raquel"]]),
  agentePorRdUser: new Map(),
  clientePorRd: new Map([["o1", "cliente-1"]]),
  talentos,
  mapeamento: { origem_por_fonte: { "cliente ativo": "inbound" } },
};

const campo = (label: string, value: string) => ({ value, custom_field_id: label, custom_field: { label } });

test("agenciados em texto livre (casos reais da conta)", () => {
  assert.deepEqual(casarTalentos("Wladson Sidney", talentos), ["wlad"]);
  assert.deepEqual(casarTalentos("Wladson", talentos), ["wlad"]);
  assert.deepEqual(casarTalentos("CMTE. Alex Bacana", talentos), ["alex"]);
  assert.deepEqual(casarTalentos("Soph Mitie", talentos), ["sophy"]);
  assert.deepEqual(casarTalentos("Athila Mendes", talentos), ["athila"]);
  assert.deepEqual(casarTalentos("Wladson Sidney e Alex Nogueira", talentos), ["wlad", "alexn"]);
  assert.deepEqual(casarTalentos("Áthila, Luiz Altamir, Felipão, Paulo Cavalcante", talentos), ["athila", "luiz", "felipao", "paulo"]);
  assert.deepEqual(casarTalentos("Alex", talentos), []); // ambíguo: Bacana ou Nogueira
  assert.deepEqual(casarTalentos("Waldonys", talentos), []); // fora do cast
  assert.deepEqual(casarTalentos("", talentos), []);
});

test("negociação real: agente pelo campo, serviço pelo produto", () => {
  const r = mapearDeal({
    id: "d1", name: " HDI NNE", amount_total: 8000, win: true, closed_at: "2026-10-23T14:07:26-03:00",
    user: { id: "conta-unica" }, organization: { id: "o1" }, deal_stage: { id: "s5" }, deal_source: { name: "Contato por E-mail" },
    deal_custom_fields: [campo("Agente", "Jéssica"), campo("Agenciado", "Wladson Sidney")],
    deal_products: [{ name: "Mestre SEM Cerimônias", price: 8000, amount: 1, total: 8000 }],
  }, ctx);
  assert.equal(r.nome, "HDI NNE");
  assert.equal(r.agente_id, "ag-jessica");
  assert.equal(r.cliente_id, "cliente-1");
  assert.equal(r.talento_id, "wlad");
  assert.equal(r.servico, "mestre_cerimonias");
  assert.equal(r.linha, "apresentacao");
  assert.equal(r.origem, "inbound");
  assert.equal(r.status, "ganha");
});

test("produto com nome de talento também conta como agenciado", () => {
  const r = mapearDeal({ id: "d2", name: "Convenção", win: null, deal_custom_fields: [campo("Agente", "Raquel")], deal_products: [{ name: "Paulo Cavalcante" }] }, ctx);
  assert.deepEqual(r.talentos_ids, ["paulo"]);
  assert.equal(r.agente_id, "ag-raquel");
  assert.equal(r.status, "aberta");
});

test("serviço pelos produtos reais do catálogo", () => {
  const m = {};
  assert.equal(servicoDeProdutos([{ name: "Palestra" }], m), "palestra");
  assert.equal(servicoDeProdutos([{ name: "Trienamento" }], m), "treinamento");
  assert.equal(servicoDeProdutos([{ name: "Satnd up" }], m), "stand_up");
  assert.equal(servicoDeProdutos([{ name: "Banda Rádio Blá" }], m), "pocket_show");
  assert.equal(servicoDeProdutos([{ name: "Produção de evento e atrações" }], m), "producao_evento");
  assert.equal(servicoDeProdutos([{ name: "PH Santos" }], { servico_por_produto: { "ph santos": "publicidade" } }), "publicidade");
});

test("origem: regras de comissão da gestão (03/12/2026)", () => {
  const m = { origem_por_fonte: { "cliente da base - fomos atras": "ativo" as const, "cliente da base - nos procurou": "inbound" as const } };
  assert.equal(origemDeFonte("Cliente Ativo", m), "indefinida"); // pendente: não diz quem buscou o negócio
  assert.equal(origemDeFonte("Cliente da base - fomos atrás", m), "ativo");
  assert.equal(origemDeFonte("Cliente da base - nos procurou", m), "inbound");
  assert.equal(origemDeFonte("Indicação por Parceiros", m), "indicacao"); // BV: comissão de venda ativa
});

test("origem: configuração vence a heurística", () => {
  assert.equal(origemDeFonte("Cliente Ativo", ctx.mapeamento), "inbound");
  assert.equal(origemDeFonte("Indicação do Agenciado", ctx.mapeamento), "indicacao");
  assert.equal(origemDeFonte("Prospecção Ativa", ctx.mapeamento), "ativo");
  assert.equal(origemDeFonte("Contato por Telefone", ctx.mapeamento), "inbound");
  assert.equal(origemDeFonte(null, ctx.mapeamento), "indefinida");
});

test("utilitários", () => {
  assert.equal(paraData("2026-03-04T00:00:00-03:00"), "2026-03-04");
  assert.equal(paraData("15/12/2026"), "2026-12-15");
  assert.equal(servicoDeTexto("Mestre de Cerimônias"), "mestre_cerimonias");
  assert.equal(tipoAtividadeDeTarefa("task"), "followup");
});
