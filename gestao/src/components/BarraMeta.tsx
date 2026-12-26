import type { LinhaMeta } from "@/lib/metas";
import { brl } from "@/lib/farol";

export const COR_FAROL: Record<string, string> = {
  vermelho: "bg-farol-vermelho",
  amarelo: "bg-farol-amarelo",
  verde: "bg-farol-verde",
  vinho: "bg-farol-vinho",
  sem_meta: "bg-borda",
};

const NIVEL: Record<string, string> = { base: "Base ✓", desafio: "Desafio ✓", superacao: "Superação 🏆" };
const NOME_NIVEL: Record<string, string> = { base: "a base", desafio: "o desafio", superacao: "a superação" };

export const fmt = (v: number, unidade: string) =>
  unidade === "moeda" ? brl(v)
  : unidade === "percentual" ? `${v.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`
  : Math.round(v).toLocaleString("pt-BR");

/** Barra de progresso da meta: marcações de base/desafio/superação, quanto falta e ritmo diário. */
export function BarraMeta({ m, compacta = false }: { m: LinhaMeta; compacta?: boolean }) {
  const menor = m.direcao === "menor_melhor";
  const teto = menor ? Math.max(m.base * 1.5, m.realizado) || 1 : Math.max(m.superacao ?? m.desafio ?? m.base, m.realizado) || 1;
  const pos = (v: number) => `${Math.min(100, (v / teto) * 100)}%`;
  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-sm font-medium truncate">{m.nome}</span>
        <span className="text-sm tabular-nums whitespace-nowrap">
          <b>{fmt(m.realizado, m.unidade)}</b>
          <span className="text-suave"> {menor ? "· limite" : "/"} {fmt(m.base, m.unidade)}</span>
        </span>
      </div>
      <div className="relative h-3 rounded-full bg-fundo overflow-hidden" role="progressbar" aria-valuenow={m.realizado} aria-valuemax={m.base} aria-label={m.nome}>
        <div className={`h-full rounded-full ${COR_FAROL[m.farolRitmo]} transition-all`} style={{ width: pos(m.realizado) }} />
        {[m.base, m.desafio, m.superacao].map((v, i) =>
          v ? <span key={i} className="absolute top-0 h-full w-0.5 bg-texto/30" style={{ left: pos(v) }} /> : null,
        )}
      </div>
      {!compacta && (
        <p className="text-xs text-suave">
          {m.nivel && <span className="mr-2 rounded bg-marca/15 px-1.5 py-0.5 font-semibold text-marca-escura">{NIVEL[m.nivel]}</span>}
          {menor
            ? (m.nivel ? <>Dentro do limite{m.nivel !== "base" ? " com folga" : ""}. Quanto menor, melhor.</> : <>Acima do limite em <b className="text-texto">{fmt(m.realizado - m.base, m.unidade)}</b>. Quanto menor, melhor.</>)
            : m.proximoAlvo
              ? <>Faltam <b className="text-texto">{fmt(m.proximoAlvo.valor - m.realizado, m.unidade)}</b> para {NOME_NIVEL[m.proximoAlvo.nivel]}{m.proximoAlvo.nivel === "base" && m.porDia > 0 && <> · ritmo: <b className="text-texto">{fmt(m.porDia, m.unidade)}/dia</b></>}</>
              : "Todas as faixas batidas!"}
        </p>
      )}
    </div>
  );
}
