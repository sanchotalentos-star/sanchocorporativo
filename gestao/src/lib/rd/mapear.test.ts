import { test } from "node:test";
import assert from "node:assert/strict";
import { mapearDeal, origemDeFonte, paraData, servicoDeTexto, tipoAtividadeDeTarefa, type Contexto } from "./mapear";

const ctx: Contexto = {
  agentePorRdUser: new Map([["u1", "agente-1"]]),
  clientePorRd: new Map([["o1", "cliente-1"]]),
  talentoPorNome: new Map([["marcelo paz", "tal-1"]]),
  mapeamento: { campo_agenciado: "cfA", campo_data_evento: "cfD", campo_servico: "cfS", origem_por_fonte: { "feira": "ativo" } },
};

test("deal ganho com campos personalizados", () => {
  const r = mapearDeal({
    id: "d1", name: "Convenção X", amount_total: 22000, win: true, closed_at: "2026-11-20T10:00:00Z",
    user: { id: "u1" }, organization: { id: "o1" }, deal_stage: { id: "s5" }, deal_source: { name: "Indicação" },
    deal_custom_fields: [
      { custom_field_id: "cfA", value: "Marcelo  Páz" },
      { custom_field_id: "cfD", value: "15/12/2026" },
      { custom_field_id: "cfS", value: "Palestra" },
    ],
  }, ctx);
  assert.equal(r.status, "ganha");
  assert.equal(r.agente_id, "agente-1");
  assert.equal(r.cliente_id, "cliente-1");
  assert.equal(r.talento_id, "tal-1");
  assert.equal(r.data_evento, "2026-12-15");
  assert.equal(r.servico, "palestra");
  assert.equal(r.linha, "palestra");
  assert.equal(r.origem, "indicacao");
  assert.equal(r.valor, 22000);
});

test("deal aberto sem dono mapeado e sem campos", () => {
  const r = mapearDeal({ id: 7, name: "Publi Marca Y", win: null, user: { id: "desconhecido" } }, ctx);
  assert.equal(r.status, "aberta");
  assert.equal(r.agente_id, null);
  assert.equal(r.servico, "publicidade"); // inferido do nome
  assert.equal(r.rd_id, "7");
});

test("origem: configuração vence a heurística", () => {
  assert.equal(origemDeFonte("Feira", ctx.mapeamento), "ativo");
  assert.equal(origemDeFonte("Instagram", ctx.mapeamento), "inbound");
  assert.equal(origemDeFonte("Prospecção", ctx.mapeamento), "ativo");
  assert.equal(origemDeFonte(null, ctx.mapeamento), "indefinida");
});

test("utilitários", () => {
  assert.equal(paraData("2026-03-04T00:00:00-03:00"), "2026-03-04");
  assert.equal(paraData("lixo"), null);
  assert.equal(servicoDeTexto("Mestre de Cerimônias"), "mestre_cerimonias");
  assert.equal(tipoAtividadeDeTarefa("call"), "ligacao");
  assert.equal(tipoAtividadeDeTarefa("outro"), "followup");
});
