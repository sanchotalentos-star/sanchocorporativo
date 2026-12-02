/** Farol único da Sancho (espelha calcular_farol/calcular_atingimento no banco). */
export type Farol = "vermelho" | "amarelo" | "verde" | "vinho" | "sem_meta";

export function atingimento(realizado: number | null, meta: number | null, menorMelhor = false): number | null {
  if (!meta) return null;
  if (!menorMelhor) return round2(((realizado ?? 0) / meta) * 100);
  if (!realizado) return 100;
  return round2((meta / realizado) * 100);
}

export function farol(pct: number | null): Farol {
  if (pct === null) return "sem_meta";
  if (pct > 100) return "vinho";
  if (pct >= 85) return "verde";
  if (pct > 40) return "amarelo";
  return "vermelho";
}

/**
 * Farol de período em andamento: compara com o ritmo esperado até hoje,
 * não com a meta cheia (ninguém fica vermelho na segunda de manhã).
 */
export function ritmo(realizado: number, meta: number, diasUteisPassados: number, diasUteisTotais: number) {
  const esperado = diasUteisTotais ? (meta * diasUteisPassados) / diasUteisTotais : meta;
  const falta = Math.max(0, meta - realizado);
  const diasRestantes = Math.max(0, diasUteisTotais - diasUteisPassados);
  return {
    esperadoAteHoje: round2(esperado),
    falta,
    porDiaNecessario: diasRestantes ? Math.ceil(falta / diasRestantes) : falta,
    // nada esperado ainda (início do período) → em dia, a menos que já tenha superado a meta
    farol: esperado > 0 ? farol(atingimento(realizado, esperado)) : realizado > meta ? "vinho" : ("verde" as Farol),
  };
}

const round2 = (n: number) => Math.round(n * 100) / 100;

export const brl = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
