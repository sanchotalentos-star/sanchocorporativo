"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { buscarOrganico, salvarDaNoticia } from "@/app/(app)/prospeccao/acoes";
import type { Noticia } from "@/lib/buscaOrganica";

const SERVICOS = ["Palestra", "Mestre de cerimônias", "Show musical", "Intervenção artística", "Publicidade com criadores", "Treinamento"];
const OCASIOES = ["Convenção de vendas", "Inauguração", "Kick-off", "SIPAT", "Festa de fim de ano", "Aniversário da empresa", "Congresso", "Feira", "Lançamento", "Premiação"];
const SEGMENTOS = ["Indústria", "Varejo", "Saúde", "Educação", "Construção", "Agronegócio", "Tecnologia", "Cooperativa", "Setor público", "Turismo"];

function Chips({ opcoes, valor, onChange }: { opcoes: string[]; valor: string; onChange: (v: string) => void }) {
  return (
    <div className="mt-2 flex flex-wrap gap-1.5">
      {opcoes.map((o) => (
        <button key={o} type="button" onClick={() => onChange(valor === o ? "" : o)}
          className={`rounded-full border px-3 py-1 text-xs ${valor === o ? "border-marca bg-marca/15 font-semibold" : "border-borda bg-superficie"}`}>{o}</button>
      ))}
    </div>
  );
}

function ItemNoticia({ n, talentos, filtros, onSalvo }: { n: Noticia; talentos: string[]; filtros: { servico: string; segmento: string; regiao: string; ocasiao: string }; onSalvo: () => void }) {
  const [aberto, setAberto] = useState(false);
  const [empresa, setEmpresa] = useState("");
  const [talento, setTalento] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [salvo, setSalvo] = useState(false);
  const [pendente, iniciar] = useTransition();
  return (
    <li className="rounded-xl border border-borda bg-superficie p-3">
      <a href={n.link} target="_blank" rel="noreferrer" className="block text-sm font-medium leading-snug hover:underline">{n.titulo}</a>
      <p className="mt-0.5 text-xs text-suave">{n.fonte}{n.data ? ` · ${new Date(n.data).toLocaleDateString("pt-BR")}` : ""}</p>
      {salvo ? <p className="mt-2 text-xs font-semibold text-farol-verde">✓ Salva nas oportunidades novas</p>
      : !aberto ? (
        <button type="button" onClick={() => setAberto(true)} className="mt-2 rounded-lg border border-borda px-2.5 py-1 text-xs font-medium hover:border-marca">+ Virar oportunidade</button>
      ) : (
        <div className="mt-2 space-y-2">
          <input value={empresa} onChange={(e) => setEmpresa(e.target.value)} placeholder="Qual empresa? Ex.: GM, Dália, M. Dias Branco"
            className="w-full rounded-lg border border-borda px-3 py-2 text-sm outline-none focus:border-marca" />
          <select value={talento} onChange={(e) => setTalento(e.target.value)} className="w-full rounded-lg border border-borda px-3 py-2 text-sm">
            <option value="">Talento a oferecer (opcional)</option>
            {talentos.map((t) => <option key={t}>{t}</option>)}
          </select>
          <div className="flex items-center gap-2">
            <button type="button" disabled={pendente} onClick={() => iniciar(async () => {
              setErro(null);
              const r = await salvarDaNoticia({ noticia: n, empresa, talento, filtros });
              if (r.ok) { setSalvo(true); onSalvo(); } else setErro(r.erro ?? "Erro ao salvar.");
            })} className="rounded-lg bg-texto px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-60">Salvar oportunidade</button>
            <button type="button" onClick={() => setAberto(false)} className="text-xs text-suave underline">Cancelar</button>
            {erro && <span className="text-xs text-farol-vermelho">{erro}</span>}
          </div>
        </div>
      )}
    </li>
  );
}

/** Busca gratuita de gatilhos de venda no Google Notícias. */
export function BuscaOrganica({ talentos, ocasiao = "", segmento = "" }: { talentos: string[]; ocasiao?: string; segmento?: string }) {
  const router = useRouter();
  const [f, setF] = useState({ servico: "", segmento, regiao: "Ceará", ocasiao });
  const [noticias, setNoticias] = useState<Noticia[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();
  const campo = "mt-1 w-full rounded-xl border border-borda bg-superficie px-3 py-2.5 text-base outline-none focus:border-marca";

  return (
    <section className="rounded-2xl border border-borda bg-superficie p-4 space-y-4">
      <div>
        <h2 className="titulo text-lg">🔎 Busca de oportunidades (gratuita)</h2>
        <p className="text-xs text-suave">Pesquisa notícias recentes de empresas anunciando convenções, eventos, inaugurações, expansões e campanhas. Escolha uma notícia, diga a empresa e ela vira oportunidade, com mensagem pronta e links para achar quem decide.</p>
      </div>
      <form onSubmit={(e) => { e.preventDefault(); setErro(null); iniciar(async () => {
        const r = await buscarOrganico(f);
        if (r.ok) setNoticias(r.noticias); else { setNoticias([]); setErro(r.erro); }
      }); }} className="space-y-4">
        <label className="block text-sm font-medium">Que momento da empresa procurar?
          <input value={f.ocasiao} onChange={(e) => setF({ ...f, ocasiao: e.target.value })} placeholder="Ex.: convenção de vendas, inauguração, aniversário" className={campo} />
          <Chips opcoes={OCASIOES} valor={f.ocasiao} onChange={(v) => setF({ ...f, ocasiao: v })} />
        </label>
        <label className="block text-sm font-medium">Segmento
          <input value={f.segmento} onChange={(e) => setF({ ...f, segmento: e.target.value })} placeholder="Ex.: indústria, hospitais, redes de varejo" className={campo} />
          <Chips opcoes={SEGMENTOS} valor={f.segmento} onChange={(v) => setF({ ...f, segmento: v })} />
        </label>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block text-sm font-medium">Região
            <input value={f.regiao} onChange={(e) => setF({ ...f, regiao: e.target.value })} placeholder="Ex.: Fortaleza, Ceará, Nordeste" className={campo} />
          </label>
          <label className="block text-sm font-medium">O que você quer oferecer?
            <input value={f.servico} onChange={(e) => setF({ ...f, servico: e.target.value })} placeholder="Ex.: palestra, show musical" className={campo} list="servicos-sancho" />
            <datalist id="servicos-sancho">{SERVICOS.map((s) => <option key={s} value={s} />)}</datalist>
          </label>
        </div>
        <button disabled={pendente} className="w-full rounded-2xl bg-texto py-3.5 font-semibold text-white disabled:opacity-60">
          {pendente ? "Buscando notícias…" : "Buscar oportunidades"}
        </button>
      </form>
      {erro && <p className="text-sm text-farol-vermelho">{erro}</p>}
      {noticias && noticias.length > 0 && (
        <div>
          <p className="mb-2 text-xs text-suave">{noticias.length} notícias recentes. Abra para ler e transforme as que têm potencial em oportunidade.</p>
          <ul className="space-y-2">
            {noticias.map((n) => <ItemNoticia key={n.link} n={n} talentos={talentos} filtros={f} onSalvo={() => router.refresh()} />)}
          </ul>
        </div>
      )}
    </section>
  );
}
