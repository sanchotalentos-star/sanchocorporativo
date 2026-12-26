"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { buscar } from "@/app/(app)/prospeccao/acoes";

const SERVICOS = ["Palestra", "Mestre de cerimônias", "Show musical", "Intervenção artística", "Publicidade com criadores", "Treinamento"];
const OCASIOES = ["Convenção de vendas", "Kick-off de ano", "SIPAT", "Festa de fim de ano", "Aniversário da empresa", "Congresso ou feira", "Lançamento de produto", "Dia da Mulher / Outubro Rosa", "Encontro de lideranças"];
const SEGMENTOS = ["Indústria", "Varejo", "Saúde", "Educação", "Construção", "Agronegócio", "Tecnologia", "Bancos e cooperativas", "Setor público"];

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

export function BuscaInteligencia({ talentos }: { talentos: string[] }) {
  const router = useRouter();
  const [f, setF] = useState({ servico: "", segmento: "", regiao: "Fortaleza e Ceará", ocasiao: "", talento: "" });
  const [msg, setMsg] = useState<{ tipo: "ok" | "erro"; texto: string } | null>(null);
  const [pendente, iniciar] = useTransition();
  const campo = "mt-1 w-full rounded-xl border border-borda bg-superficie px-3 py-2.5 text-base outline-none focus:border-marca";

  return (
    <form onSubmit={(e) => { e.preventDefault(); setMsg(null); iniciar(async () => {
      const r = await buscar(f);
      setMsg(r.ok ? { tipo: "ok", texto: r.qtd === 1 ? "1 oportunidade nova encontrada." : `${r.qtd} oportunidades novas encontradas.` } : { tipo: "erro", texto: r.erro });
      if (r.ok) router.refresh();
    }); }} className="rounded-2xl border border-borda bg-superficie p-4 space-y-4">
      <div>
        <h2 className="titulo text-lg">🧭 Agente de inteligência de mercado</h2>
        <p className="text-xs text-suave">Diga o que quer vender e onde. O agente pesquisa na internet empresas com um motivo atual para contratar e traz o contexto, quem decide, o canal de contato e uma mensagem pronta, com as fontes.</p>
      </div>
      <label className="block text-sm font-medium">O que você quer oferecer?
        <input value={f.servico} onChange={(e) => setF({ ...f, servico: e.target.value })} placeholder="Ex.: palestra sobre liderança, show para festa de fim de ano" className={campo} />
        <Chips opcoes={SERVICOS} valor={f.servico} onChange={(v) => setF({ ...f, servico: v })} />
      </label>
      <label className="block text-sm font-medium">Para que ocasião?
        <input value={f.ocasiao} onChange={(e) => setF({ ...f, ocasiao: e.target.value })} placeholder="Ex.: convenção de vendas no 1º trimestre" className={campo} />
        <Chips opcoes={OCASIOES} valor={f.ocasiao} onChange={(v) => setF({ ...f, ocasiao: v })} />
      </label>
      <label className="block text-sm font-medium">Qual segmento?
        <input value={f.segmento} onChange={(e) => setF({ ...f, segmento: e.target.value })} placeholder="Ex.: indústria, redes de varejo, hospitais" className={campo} />
        <Chips opcoes={SEGMENTOS} valor={f.segmento} onChange={(v) => setF({ ...f, segmento: v })} />
      </label>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-sm font-medium">Região
          <input value={f.regiao} onChange={(e) => setF({ ...f, regiao: e.target.value })} placeholder="Ex.: Fortaleza, Nordeste, Brasil" className={campo} />
        </label>
        <label className="block text-sm font-medium">Talento específico <span className="font-normal text-suave">(opcional)</span>
          <select value={f.talento} onChange={(e) => setF({ ...f, talento: e.target.value })} className={campo}>
            <option value="">Qualquer talento do cast</option>
            {talentos.map((t) => <option key={t}>{t}</option>)}
          </select>
        </label>
      </div>
      <button disabled={pendente} className="w-full rounded-2xl bg-texto py-3.5 font-semibold text-white disabled:opacity-60">
        {pendente ? "Pesquisando na internet… pode levar 1 a 2 minutos" : "🔎 Buscar oportunidades"}
      </button>
      {msg && <p className={`text-sm ${msg.tipo === "ok" ? "text-farol-verde" : "text-farol-vermelho"}`}>{msg.texto}</p>}
    </form>
  );
}
