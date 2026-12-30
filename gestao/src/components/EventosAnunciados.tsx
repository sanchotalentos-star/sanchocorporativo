"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { adicionarEvento, buscarAnunciados } from "@/app/(app)/eventos/acoes";
import type { Noticia } from "@/lib/buscaOrganica";

function Incluir({ n, aoIncluir }: { n: Noticia | null; aoIncluir: () => void }) {
  const [f, setF] = useState({ nome: n?.titulo.slice(0, 160) ?? "", data_inicio: "", data_fim: "", local: "", uf: "", organizador: "" });
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();
  const campo = "mt-0.5 w-full rounded-lg border border-borda bg-superficie px-2 py-2 text-base";
  return (
    <div className="mt-2 grid gap-2 rounded-xl border border-marca/40 bg-marca/5 p-3 text-xs sm:grid-cols-2">
      <label className="sm:col-span-2">Nome do evento<input value={f.nome} onChange={(e) => setF({ ...f, nome: e.target.value })} className={campo} /></label>
      <label>Começa em<input type="date" value={f.data_inicio} onChange={(e) => setF({ ...f, data_inicio: e.target.value })} className={campo} /></label>
      <label>Termina em (opcional)<input type="date" value={f.data_fim} onChange={(e) => setF({ ...f, data_fim: e.target.value })} className={campo} /></label>
      <label>Cidade<input value={f.local} onChange={(e) => setF({ ...f, local: e.target.value })} className={campo} /></label>
      <label>UF<input value={f.uf} maxLength={2} onChange={(e) => setF({ ...f, uf: e.target.value })} className={campo} /></label>
      <label className="sm:col-span-2">Quem organiza<input value={f.organizador} onChange={(e) => setF({ ...f, organizador: e.target.value })} className={campo} /></label>
      <div className="flex items-center gap-2 sm:col-span-2">
        <button type="button" disabled={pendente} onClick={() => iniciar(async () => {
          setErro(null);
          const r = await adicionarEvento({ ...f, data_fim: f.data_fim || null, fonte_url: n?.link?.startsWith("https://") ? n.link : null });
          if (r.ok) aoIncluir(); else setErro(r.erro);
        })} className="rounded-lg bg-texto px-3 py-2 font-semibold text-white disabled:opacity-60">Incluir no calendário</button>
        {erro && <span className="text-farol-vermelho">{erro}</span>}
      </div>
    </div>
  );
}

export function EventosAnunciados() {
  const router = useRouter();
  const [regiao, setRegiao] = useState("Ceará");
  const [lista, setLista] = useState<Noticia[] | null>(null);
  const [aberto, setAberto] = useState<string | null>(null);
  const [incluidos, setIncluidos] = useState<string[]>([]);
  const [pendente, iniciar] = useTransition();
  return (
    <section className="space-y-3 rounded-2xl border border-borda bg-superficie p-4">
      <div>
        <h2 className="titulo text-lg">Eventos anunciados</h2>
        <p className="text-sm text-suave">Busca gratuita no Google Notícias por congressos, feiras, convenções e encontros anunciados. Achou um bom? Inclua com a data no calendário.</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <input value={regiao} onChange={(e) => setRegiao(e.target.value)} aria-label="Região" placeholder="Ceará, Nordeste, Brasil…" className="min-w-0 flex-1 rounded-xl border border-borda bg-superficie px-3 py-2.5 text-base" />
        <button type="button" disabled={pendente} onClick={() => iniciar(async () => { const r = await buscarAnunciados(regiao); setLista(r.ok ? r.noticias : []); })}
          className="rounded-xl bg-texto px-4 py-2.5 font-semibold text-white disabled:opacity-60">{pendente ? "Buscando…" : "Buscar"}</button>
        <button type="button" onClick={() => setAberto(aberto === "manual" ? null : "manual")} className="rounded-xl border border-borda px-4 py-2.5 font-semibold">+ Evento</button>
      </div>
      {aberto === "manual" && <Incluir n={null} aoIncluir={() => { setAberto(null); router.refresh(); }} />}
      {lista && lista.length === 0 && <p className="text-sm text-suave">Nada encontrado agora. Tente outra região.</p>}
      {lista && lista.length > 0 && (
        <ul className="divide-y divide-borda">
          {lista.map((n) => (
            <li key={n.link} className="py-3">
              <a href={n.link} target="_blank" rel="noreferrer" className="font-medium hover:underline">{n.titulo}</a>
              <p className="text-xs text-suave">{n.fonte}{n.data ? ` · ${new Date(n.data).toLocaleDateString("pt-BR")}` : ""}</p>
              {incluidos.includes(n.link) ? <p className="mt-1 text-xs font-semibold text-farol-verde">✓ Incluído no calendário</p>
                : aberto === n.link ? <Incluir n={n} aoIncluir={() => { setIncluidos((l) => [...l, n.link]); setAberto(null); router.refresh(); }} />
                : <button type="button" onClick={() => setAberto(n.link)} className="mt-1 text-sm font-semibold text-marca-escura underline">+ Incluir no calendário</button>}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
