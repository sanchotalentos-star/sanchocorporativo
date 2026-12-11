/** Datas no fuso de Fortaleza (UTC−3, sem horário de verão). */
const FUSO_MS = -3 * 3600 * 1000;

export const hojeISO = (agora = new Date()) => new Date(agora.getTime() + FUSO_MS).toISOString().slice(0, 10);

const d = (iso: string) => new Date(iso + "T12:00:00Z");
const iso = (x: Date) => x.toISOString().slice(0, 10);
export const somarDias = (s: string, n: number) => iso(new Date(d(s).getTime() + n * 86400000));

export function inicioSemana(s: string) {
  const dow = d(s).getUTCDay() || 7; // seg=1 … dom=7
  return somarDias(s, 1 - dow);
}
export const fimSemana = (s: string) => somarDias(inicioSemana(s), 6);
export const inicioMes = (s: string) => s.slice(0, 8) + "01";
export function fimMes(s: string) {
  const x = d(inicioMes(s));
  return iso(new Date(Date.UTC(x.getUTCFullYear(), x.getUTCMonth() + 1, 0, 12)));
}

/** Dias úteis (seg–sex) em [ini, fim]. */
export function diasUteis(ini: string, fim: string) {
  let n = 0;
  for (let x = ini; x <= fim; x = somarDias(x, 1)) {
    const w = d(x).getUTCDay();
    if (w !== 0 && w !== 6) n++;
  }
  return n;
}

export type Periodo = { tipo: "semana" | "mes"; inicio: string; fim: string; uteisTotais: number; uteisPassados: number };

/** "Passados" conta o dia de hoje pela metade: o dia ainda está em andamento. */
export function periodo(tipo: "semana" | "mes", hoje = hojeISO()): Periodo {
  const inicio = tipo === "semana" ? inicioSemana(hoje) : inicioMes(hoje);
  const fim = tipo === "semana" ? fimSemana(hoje) : fimMes(hoje);
  const ontem = somarDias(hoje, -1);
  const ehUtil = diasUteis(hoje, hoje) === 1;
  const passados = (ontem >= inicio ? diasUteis(inicio, ontem) : 0) + (ehUtil ? 0.5 : 0);
  return { tipo, inicio, fim, uteisTotais: diasUteis(inicio, fim), uteisPassados: passados };
}

export const dataBR = (s: string | null | undefined) =>
  s ? new Date(s.length === 10 ? s + "T12:00:00Z" : s).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", timeZone: "America/Fortaleza" }) : "—";
