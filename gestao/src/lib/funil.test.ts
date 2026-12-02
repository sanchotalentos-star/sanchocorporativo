import { test } from "node:test";
import assert from "node:assert/strict";
import { engenhariaReversa, taxasHistoricas, TAXAS_PADRAO } from "./funil";
import { diasUteis, inicioSemana, fimMes, periodo } from "./periodo";

test("funil reverso: R$ 60 mil, ticket R$ 8 mil, taxas padrão", () => {
  const r = engenhariaReversa(60000, 8000, TAXAS_PADRAO, 21);
  assert.deepEqual(r, { contratos: 8, propostas: 27, reunioes: 39, efetivas: 156, ligacoes: 520, ligacoesPorDia: 25 });
});

test("taxas históricas só valem com volume mínimo", () => {
  const pouco = taxasHistoricas({ ligacoes: 5, ligacoes_efetivas: 4 });
  assert.equal(pouco.efetividade_ligacao, TAXAS_PADRAO.efetividade_ligacao);
  assert.equal(pouco.fonte.efetividade_ligacao, "padrao");
  const muito = taxasHistoricas({ ligacoes: 100, ligacoes_efetivas: 40 });
  assert.equal(muito.efetividade_ligacao, 0.4);
  assert.equal(muito.fonte.efetividade_ligacao, "real");
});

test("períodos", () => {
  assert.equal(inicioSemana("2026-12-02"), "2026-11-30"); // quarta → segunda
  assert.equal(inicioSemana("2026-12-06"), "2026-11-30"); // domingo → segunda anterior
  assert.equal(fimMes("2026-02-10"), "2026-02-28");
  assert.equal(diasUteis("2026-12-01", "2026-12-31"), 23);
  const p = periodo("semana", "2026-12-02"); // seg e ter completos + meia quarta
  assert.equal(p.uteisPassados, 2.5);
  assert.equal(p.uteisTotais, 5);
});
