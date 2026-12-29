import { test } from "node:test";
import assert from "node:assert/strict";
import { casarNome, decodificarPacote } from "./voz";

const cod = (o: unknown) => "#v=" + Buffer.from(JSON.stringify(o), "utf8").toString("base64url");

test("decodifica pacote com acentos e valida", () => {
  const r = decodificarPacote(cod({ v: 1, itens: [{ t: "atividade", tipo: "ligacao", cliente: "Grupo São João", resultado: "Pediu proposta" }] }));
  assert.ok(r.ok);
  if (r.ok) { assert.equal(r.pacote.itens[0].t, "atividade"); assert.equal((r.pacote.itens[0] as { cliente: string }).cliente, "Grupo São João"); }
});

test("recusa tipo de atividade desconhecido e lixo", () => {
  assert.equal(decodificarPacote(cod({ v: 1, itens: [{ t: "atividade", tipo: "hackear" }] })).ok, false);
  assert.equal(decodificarPacote("#v=@@@").ok, false);
  assert.equal(decodificarPacote("").ok, false);
});

test("casa nomes falados com o cadastro", () => {
  const l = [{ nome: "Raquel Silva" }, { nome: "Jéssica" }, { nome: "Grupo Comercial Maia" }];
  assert.equal(casarNome("raquel", l)?.nome, "Raquel Silva");
  assert.equal(casarNome("Jessica", l)?.nome, "Jéssica");
  assert.equal(casarNome("comercial maia", l)?.nome, "Grupo Comercial Maia");
  assert.equal(casarNome("xpto", l), null);
  assert.equal(casarNome("Grupo Comercial Maia", [{ nome: "Comercial Maia" }, { nome: "Maia" }])?.nome, "Comercial Maia");
});
