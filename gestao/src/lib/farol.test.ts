import { test } from "node:test";
import assert from "node:assert/strict";
import { atingimento, farol, ritmo } from "./farol";

test("faixas do farol", () => {
  assert.equal(farol(null), "sem_meta");
  assert.equal(farol(0), "vermelho");
  assert.equal(farol(40), "vermelho");
  assert.equal(farol(41), "amarelo");
  assert.equal(farol(84.99), "amarelo");
  assert.equal(farol(85), "verde");
  assert.equal(farol(100), "verde");
  assert.equal(farol(100.01), "vinho");
});

test("atingimento com direção", () => {
  assert.equal(atingimento(5, 10), 50);
  assert.equal(atingimento(5, 0), null);
  assert.equal(atingimento(5, 10, true), 200); // menor é melhor
  assert.equal(atingimento(0, 10, true), 100);
});

test("ritmo: segunda de manhã não é vermelho", () => {
  const r = ritmo(0, 100, 0, 5);
  assert.equal(r.farol, "verde"); // nada era esperado ainda
  const meio = ritmo(30, 100, 3, 5); // esperado 60 → 50%
  assert.equal(meio.farol, "amarelo");
  assert.equal(meio.porDiaNecessario, 35);
});
