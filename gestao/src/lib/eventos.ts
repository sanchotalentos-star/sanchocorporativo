/** Calendário de eventos para prospecção: próxima edição e janela de abordagem. */
export type EventoMercado = {
  id: string; nome: string; categoria: string; descricao: string | null; publico: string | null; servicos: string[];
  recorrente: boolean; mes_inicio: number | null; mes_fim: number | null; dia: number | null; semana_ordinal: number | null; dia_semana: number | null;
  data_inicio: string | null; data_fim: string | null; local: string | null; uf: string | null; organizador: string | null;
  antecedencia_dias: number; confirmar_data: boolean; fonte_url: string | null; origem: string;
};
export type Edicao = { inicio: string; fim: string; anoTodo: boolean };
export type Janela = { abre: string; fecha: string; estado: "cedo" | "aberta" | "fechada" };

const iso = (a: number, m: number, d: number) => `${a}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
const ultimoDia = (a: number, m: number) => new Date(Date.UTC(a, m, 0)).getUTCDate();
export const somar = (d: string, dias: number) => new Date(Date.parse(d + "T12:00:00Z") + dias * 86400000).toISOString().slice(0, 10);
export const diasEntre = (a: string, b: string) => Math.round((Date.parse(b + "T12:00:00Z") - Date.parse(a + "T12:00:00Z")) / 86400000);

function enesimoDiaSemana(a: number, m: number, n: number, dow: number) {
  const primeiro = new Date(Date.UTC(a, m - 1, 1)).getUTCDay();
  return 1 + ((dow - primeiro + 7) % 7) + (n - 1) * 7;
}

/** Edição de um ano (recorrente). Intervalos que viram o ano (ex.: dez–fev) começam no ano dado. */
function edicaoNoAno(e: EventoMercado, a: number): Edicao {
  const mi = e.mes_inicio!, mf = e.mes_fim ?? mi;
  const anoTodo = mi === 1 && mf === 12 && !e.dia && !e.semana_ordinal;
  let di: number;
  if (e.semana_ordinal != null && e.dia_semana != null) di = enesimoDiaSemana(a, mi, e.semana_ordinal, e.dia_semana);
  else di = Math.min(e.dia ?? 1, ultimoDia(a, mi));
  const pontual = e.dia != null || e.semana_ordinal != null;
  const af = mf < mi ? a + 1 : a;
  return { inicio: iso(a, mi, di), fim: pontual && mf === mi ? iso(a, mi, di) : iso(af, mf, ultimoDia(af, mf)), anoTodo };
}

/** Próxima edição que ainda não terminou. */
export function proximaEdicao(e: EventoMercado, hoje: string): Edicao | null {
  if (!e.recorrente) {
    if (!e.data_inicio) return null;
    const fim = e.data_fim ?? e.data_inicio;
    return fim >= hoje ? { inicio: e.data_inicio, fim, anoTodo: false } : null;
  }
  if (!e.mes_inicio) return null;
  const a = Number(hoje.slice(0, 4));
  for (const ano of [a - 1, a, a + 1]) {
    const ed = edicaoNoAno(e, ano);
    if (ed.fim >= hoje) return ed;
  }
  return null;
}

/** Janela de abordagem: abre "antecedência" dias antes do início e fecha uma semana antes do fim (do início, se pontual). */
export function janela(e: EventoMercado, ed: Edicao, hoje: string): Janela {
  if (ed.anoTodo) return { abre: ed.inicio, fecha: ed.fim, estado: "aberta" };
  const abre = somar(ed.inicio, -e.antecedencia_dias);
  const fecha = ed.inicio === ed.fim ? somar(ed.inicio, -7) : somar(ed.fim, -14);
  return { abre, fecha, estado: hoje < abre ? "cedo" : hoje > fecha ? "fechada" : "aberta" };
}

export type ItemCalendario = { evento: EventoMercado; edicao: Edicao; janela: Janela };

export function montarCalendario(eventos: EventoMercado[], hoje: string, meses = 12): ItemCalendario[] {
  const limite = somar(hoje, meses * 31);
  return eventos.flatMap((evento) => {
    const edicao = proximaEdicao(evento, hoje);
    if (!edicao || edicao.inicio > limite) return [];
    return [{ evento, edicao, janela: janela(evento, edicao, hoje) }];
  }).sort((a, b) => (a.edicao.anoTodo ? 1 : 0) - (b.edicao.anoTodo ? 1 : 0) || a.edicao.inicio.localeCompare(b.edicao.inicio));
}

/** Tarefas do dia: janelas abertas ainda não trabalhadas nesta edição, as que fecham antes primeiro. */
export function tarefasDoDia(cal: ItemCalendario[], trabalhados: Set<string>, n = 3): ItemCalendario[] {
  return cal
    .filter((i) => i.janela.estado === "aberta" && !trabalhados.has(`${i.evento.id}|${i.edicao.inicio}`))
    .sort((a, b) => (a.edicao.anoTodo ? 1 : 0) - (b.edicao.anoTodo ? 1 : 0) || a.janela.fecha.localeCompare(b.janela.fecha))
    .slice(0, n);
}

const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
export function quando(i: ItemCalendario): string {
  const { inicio, fim, anoTodo } = i.edicao;
  if (anoTodo) return "o ano todo";
  const [a, m, d] = inicio.split("-").map(Number);
  const [af, mf] = fim.split("-").map(Number);
  const pontual = i.evento.dia != null || i.evento.semana_ordinal != null || (!i.evento.recorrente && inicio === fim);
  if (pontual) return `${d}/${String(m).padStart(2, "0")}/${a}`;
  if (!i.evento.recorrente) return `${d}/${String(m).padStart(2, "0")} a ${fim.slice(8)}/${fim.slice(5, 7)}/${af}`;
  return m === mf ? `${MESES[m - 1]}/${a}` : `${MESES[m - 1]}–${MESES[mf - 1]}/${af}`;
}

export const CATEGORIA: Record<string, string> = {
  corporativo: "Corporativo", campanha: "Campanha de saúde", data_profissional: "Data comemorativa", entidade: "Congresso e feira", regional: "Ceará",
};
export const SERVICO: Record<string, string> = {
  palestra: "palestra", mestre_cerimonias: "MC", pocket_show: "show", stand_up: "stand-up", intervencao: "intervenção artística", treinamento: "treinamento",
};
