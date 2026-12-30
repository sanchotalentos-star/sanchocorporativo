import { test } from "node:test";
import assert from "node:assert/strict";
import { janela, montarCalendario, proximaEdicao, quando, tarefasDoDia, type EventoMercado } from "./eventos";

const base: EventoMercado = { id: "x", nome: "", categoria: "corporativo", descricao: null, publico: null, servicos: [], recorrente: true,
  mes_inicio: null, mes_fim: null, dia: null, semana_ordinal: null, dia_semana: null, data_inicio: null, data_fim: null,
  local: null, uf: null, organizador: null, antecedencia_dias: 60, confirmar_data: false, fonte_url: null, origem: "base_historica" };
const ev = (o: Partial<EventoMercado>) => ({ ...base, ...o });

test("dia fixo: próxima edição pula para o ano seguinte quando já passou", () => {
  const e = ev({ mes_inicio: 3, mes_fim: 3, dia: 8 });
  assert.deepEqual(proximaEdicao(e, "2026-12-29"), { inicio: "2027-03-08", fim: "2027-03-08", anoTodo: false });
});

test("segundo domingo de maio (Dia das Mães) e de agosto", () => {
  assert.equal(proximaEdicao(ev({ mes_inicio: 5, mes_fim: 5, semana_ordinal: 2, dia_semana: 0 }), "2027-01-10")?.inicio, "2027-05-09");
  assert.equal(proximaEdicao(ev({ mes_inicio: 8, mes_fim: 8, semana_ordinal: 2, dia_semana: 0 }), "2026-01-01")?.inicio, "2026-08-09");
});

test("intervalo que vira o ano (dez–fev) continua valendo em janeiro", () => {
  const e = ev({ mes_inicio: 12, mes_fim: 2 });
  assert.deepEqual(proximaEdicao(e, "2027-01-15"), { inicio: "2026-12-01", fim: "2027-02-28", anoTodo: false });
  assert.equal(quando({ evento: e, edicao: proximaEdicao(e, "2027-01-15")!, janela: janela(e, proximaEdicao(e, "2027-01-15")!, "2027-01-15") }), "dez–fev/2027");
});

test("janela de abordagem: cedo, aberta, fechada", () => {
  const e = ev({ mes_inicio: 3, mes_fim: 3, dia: 8, antecedencia_dias: 75 });
  const ed = proximaEdicao(e, "2026-12-01")!;
  assert.equal(janela(e, ed, "2026-12-01").estado, "cedo");
  assert.equal(janela(e, ed, "2027-01-10").estado, "aberta");
  assert.equal(janela(e, ed, "2027-03-05").estado, "fechada");
});

test("tarefas do dia: só janelas abertas, sem as já trabalhadas, as que fecham antes primeiro", () => {
  const a = ev({ id: "a", mes_inicio: 3, mes_fim: 3, dia: 8, antecedencia_dias: 90 });
  const b = ev({ id: "b", mes_inicio: 1, mes_fim: 3, antecedencia_dias: 100 });
  const c = ev({ id: "c", mes_inicio: 1, mes_fim: 12 });
  const d = ev({ id: "d", mes_inicio: 10, mes_fim: 10, dia: 15 });
  const cal = montarCalendario([a, b, c, d], "2027-01-05");
  assert.deepEqual(tarefasDoDia(cal, new Set()).map((i) => i.evento.id), ["a", "b", "c"]);
  assert.deepEqual(tarefasDoDia(cal, new Set(["a|2027-03-08"])).map((i) => i.evento.id), ["b", "c"]);
});

test("evento agendado some depois que termina", () => {
  const e = ev({ recorrente: false, data_inicio: "2027-04-10", data_fim: "2027-04-12" });
  assert.equal(proximaEdicao(e, "2027-04-11")?.inicio, "2027-04-10");
  assert.equal(proximaEdicao(e, "2027-04-13"), null);
});
