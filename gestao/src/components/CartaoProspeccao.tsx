"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { mudarStatus } from "@/app/(app)/prospeccao/acoes";
import { linksDecisor } from "@/lib/buscaOrganica";

export type Prospeccao = {
  id: string; empresa: string; segmento: string | null; cidade: string | null; contexto: string; por_que_sancho: string | null;
  talentos_sugeridos: string[]; servico_sugerido: string | null; decisor_cargo: string | null; decisor_nome: string | null;
  decisor_perfil_url: string | null; contato_publico: string | null; abordagem: string | null; fontes: string[]; status: string; criada_em: string;
};

const STATUS: Record<string, string> = { nova: "Nova", abordando: "Abordando", descartada: "Descartada", virou_negociacao: "Virou negociação" };
const dominio = (u: string) => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return u.slice(0, 30); } };
const link = (s: string | null) => (s && /^https?:\/\//.test(s) ? s : null);

export function CartaoProspeccao({ p }: { p: Prospeccao }) {
  const router = useRouter();
  const [copiado, setCopiado] = useState(false);
  const [pendente, iniciar] = useTransition();
  const acao = (s: "abordando" | "descartada" | "virou_negociacao") => iniciar(async () => { await mudarStatus(p.id, s); router.refresh(); });
  const contatoUrl = link(p.contato_publico);

  return (
    <article className={`rounded-2xl border bg-superficie p-4 ${p.status === "descartada" ? "opacity-60" : ""} ${p.status === "nova" ? "border-marca/40" : "border-borda"}`}>
      <header className="flex items-start justify-between gap-2">
        <div>
          <h3 className="font-bold leading-tight">{p.empresa}</h3>
          <p className="text-xs text-suave">{[p.segmento, p.cidade].filter(Boolean).join(" · ")}</p>
        </div>
        <span className="shrink-0 rounded-full bg-fundo px-2 py-0.5 text-[11px] font-semibold">{STATUS[p.status] ?? p.status}</span>
      </header>
      <p className="mt-3 text-sm"><b>Contexto:</b> {p.contexto}</p>
      {p.por_que_sancho && <p className="mt-1 text-sm"><b>Por que a Sancho:</b> {p.por_que_sancho}</p>}
      {(p.talentos_sugeridos.length > 0 || p.servico_sugerido) && (
        <p className="mt-2 flex flex-wrap gap-1.5 text-xs">
          {p.servico_sugerido && <span className="rounded-full bg-marca/15 px-2 py-0.5 font-semibold">{p.servico_sugerido}</span>}
          {p.talentos_sugeridos.map((t) => <span key={t} className="rounded-full border border-borda px-2 py-0.5">{t}</span>)}
        </p>
      )}
      <div className="mt-3 rounded-xl bg-fundo p-3 text-sm">
        <p><b>Quem decide:</b> {p.decisor_nome ? `${p.decisor_nome} · ` : ""}{p.decisor_cargo || "não identificado"}
          {link(p.decisor_perfil_url) && <> · <a href={p.decisor_perfil_url!} target="_blank" rel="noreferrer" className="underline">perfil</a></>}</p>
        {!p.decisor_nome && (() => { const l = linksDecisor(p.empresa, p.decisor_cargo || "RH / Marketing / Eventos"); return (
          <p className="mt-1 text-xs"><b>Achar o decisor:</b>{" "}
            <a href={l.linkedin} target="_blank" rel="noreferrer" className="underline">no LinkedIn</a> ·{" "}
            <a href={l.contato} target="_blank" rel="noreferrer" className="underline">contato da empresa</a></p>
        ); })()}
        <p className="mt-1"><b>Contato público:</b> {p.contato_publico ? (contatoUrl ? <a href={contatoUrl} target="_blank" rel="noreferrer" className="underline">{dominio(contatoUrl)}</a> : p.contato_publico) : "não encontrado"}</p>
      </div>
      {p.abordagem && (
        <details className="mt-3">
          <summary className="cursor-pointer text-sm font-medium text-marca-escura">💬 Mensagem sugerida</summary>
          <p className="mt-2 whitespace-pre-line rounded-xl border border-borda p-3 text-sm">{p.abordagem}</p>
          <button type="button" onClick={async () => { await navigator.clipboard.writeText(p.abordagem!); setCopiado(true); setTimeout(() => setCopiado(false), 2000); }}
            className="mt-2 rounded-lg border border-borda px-3 py-1.5 text-xs font-medium">{copiado ? "✓ Copiada" : "Copiar mensagem"}</button>
        </details>
      )}
      {p.fontes.length > 0 && (
        <p className="mt-3 text-[11px] text-suave">Fontes: {p.fontes.slice(0, 4).map((f, i) => <span key={f}>{i > 0 && " · "}<a href={f} target="_blank" rel="noreferrer" className="underline">{dominio(f)}</a></span>)}</p>
      )}
      <footer className="mt-3 flex flex-wrap gap-2">
        {p.status === "nova" && <>
          <button disabled={pendente} onClick={() => acao("abordando")} className="rounded-xl bg-texto px-3 py-2 text-xs font-semibold text-white disabled:opacity-60">Vou abordar</button>
          <button disabled={pendente} onClick={() => acao("descartada")} className="rounded-xl border border-borda px-3 py-2 text-xs">Descartar</button>
        </>}
        {p.status === "abordando" && <>
          <button disabled={pendente} onClick={() => acao("virou_negociacao")} className="rounded-xl bg-farol-verde px-3 py-2 text-xs font-semibold text-white disabled:opacity-60">Virou negociação no RD</button>
          <button disabled={pendente} onClick={() => acao("descartada")} className="rounded-xl border border-borda px-3 py-2 text-xs">Não avançou</button>
        </>}
      </footer>
    </article>
  );
}
