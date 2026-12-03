"use client";
import { useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { desfazerUltima, lancarAtividade } from "@/app/(app)/acoes";

const PRINCIPAIS = [
  { tipo: "ligacao", rotulo: "Ligação", emoji: "📞" },
  { tipo: "ligacao_efetiva", rotulo: "Falei c/ decisor", emoji: "🎯" },
  { tipo: "whatsapp", rotulo: "WhatsApp", emoji: "💬" },
  { tipo: "email", rotulo: "E-mail", emoji: "✉️" },
  { tipo: "followup", rotulo: "Follow-up", emoji: "🔁" },
  { tipo: "reuniao_agendada", rotulo: "Reunião marcada", emoji: "🗓️" },
];
const OUTROS = [
  { tipo: "reuniao_realizada", rotulo: "Reunião feita", emoji: "🤝" },
  { tipo: "briefing", rotulo: "Briefing", emoji: "📝" },
  { tipo: "indicacao_solicitada", rotulo: "Pedi indicação", emoji: "🙋" },
  { tipo: "indicacao_recebida", rotulo: "Recebi indicação", emoji: "🎁" },
  { tipo: "cliente_reativado", rotulo: "Cliente reativado", emoji: "♻️" },
];

type Cliente = { id: string; nome: string };

export function LancamentoRapido({ recentes, todos }: { recentes: Cliente[]; todos: Cliente[] }) {
  const router = useRouter();
  const [aberto, setAberto] = useState(false);
  const [tipo, setTipo] = useState<string | null>(null);
  const [cliente, setCliente] = useState<Cliente | null>(null);
  const [busca, setBusca] = useState("");
  const [maisTipos, setMaisTipos] = useState(false);
  const [detalhes, setDetalhes] = useState(false);
  const [proximo, setProximo] = useState("");
  const [quando, setQuando] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();

  // Abre pelo botão "+" da navegação (evento) ou por link direto /hoje?lancar=1
  useEffect(() => {
    const abrir = () => setAberto(true);
    window.addEventListener("abrir-lancamento", abrir);
    if (new URLSearchParams(window.location.search).get("lancar") === "1") {
      abrir();
      window.history.replaceState(null, "", "/hoje");
    }
    return () => window.removeEventListener("abrir-lancamento", abrir);
  }, []);

  const filtrados = useMemo(() => {
    if (busca.trim().length < 2) return recentes;
    const q = busca.toLowerCase();
    return todos.filter((c) => c.nome.toLowerCase().includes(q)).slice(0, 8);
  }, [busca, recentes, todos]);

  function limpar() {
    setTipo(null); setCliente(null); setBusca(""); setDetalhes(false); setProximo(""); setQuando(null); setMaisTipos(false);
  }

  function salvar() {
    if (!tipo) return;
    iniciar(async () => {
      const r = await lancarAtividade({ tipo, clienteId: cliente?.id, proximoPasso: proximo, proximoPassoEm: quando });
      if (r.ok) {
        limpar();
        setAberto(false);
        setAviso("Atividade registrada");
        setTimeout(() => setAviso(null), 5000);
        router.refresh();
      } else setAviso(r.erro);
    });
  }

  const dias = (n: number) => new Date(Date.now() + n * 86400000 - 3 * 3600000).toISOString().slice(0, 10);

  return (
    <>
      <button onClick={() => setAberto(true)} className="hidden md:flex fixed right-8 bottom-8 h-14 items-center gap-2 rounded-full bg-marca px-6 font-semibold shadow-lg active:scale-95">
        <span className="text-xl leading-none">+</span> Lançar atividade
      </button>

      {aviso && (
        <div className="fixed inset-x-4 bottom-24 md:bottom-28 md:left-auto md:right-8 md:w-80 z-40 flex items-center justify-between rounded-xl bg-texto px-4 py-3 text-sm text-white shadow-lg">
          <span>✓ {aviso}</span>
          {aviso === "Atividade registrada" && (
            <button className="font-semibold text-marca" onClick={() => iniciar(async () => { await desfazerUltima(); setAviso(null); router.refresh(); })}>Desfazer</button>
          )}
        </div>
      )}

      {aberto && (
        <div className="fixed inset-0 z-30 flex items-end md:items-center justify-center bg-black/40" onClick={() => setAberto(false)}>
          <div role="dialog" aria-modal="true" aria-label="Lançar atividade" className="w-full md:max-w-lg max-h-[88dvh] overflow-y-auto rounded-t-3xl md:rounded-3xl bg-superficie p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))]" onClick={(e) => e.stopPropagation()}>
            <div className="mx-auto mb-4 h-1.5 w-10 rounded-full bg-borda md:hidden" />
            <h2 className="titulo text-2xl">O que você fez?</h2>

            <div className="mt-3 grid grid-cols-3 gap-2">
              {[...PRINCIPAIS, ...(maisTipos ? OUTROS : [])].map((t) => (
                <button key={t.tipo} onClick={() => setTipo(t.tipo)}
                  className={`rounded-2xl border p-3 text-center text-[13px] leading-tight active:scale-95 ${tipo === t.tipo ? "border-marca bg-marca/15 font-semibold" : "border-borda"}`}>
                  <span className="block text-xl">{t.emoji}</span>{t.rotulo}
                </button>
              ))}
            </div>
            {!maisTipos && <button onClick={() => setMaisTipos(true)} className="mt-2 text-sm text-marca-escura font-medium">+ outros tipos</button>}

            {tipo && (
              <div className="mt-5">
                <p className="text-sm font-medium">Com quem? <span className="text-suave font-normal">(opcional)</span></p>
                <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar cliente…"
                  className="mt-2 w-full rounded-xl border border-borda px-3 py-2.5 text-base outline-none focus:border-marca" />
                <div className="mt-2 flex flex-wrap gap-2">
                  {filtrados.map((c) => (
                    <button key={c.id} onClick={() => setCliente(cliente?.id === c.id ? null : c)}
                      className={`rounded-full border px-3 py-1.5 text-sm ${cliente?.id === c.id ? "border-marca bg-marca/15 font-semibold" : "border-borda"}`}>
                      {c.nome}
                    </button>
                  ))}
                  {filtrados.length === 0 && <span className="text-sm text-suave">Nenhum cliente encontrado no RD.</span>}
                </div>

                {!detalhes ? (
                  <button onClick={() => setDetalhes(true)} className="mt-4 text-sm text-marca-escura font-medium">+ próximo passo</button>
                ) : (
                  <div className="mt-4 space-y-2">
                    <input value={proximo} onChange={(e) => setProximo(e.target.value)} placeholder="Ex.: enviar proposta da palestra"
                      className="w-full rounded-xl border border-borda px-3 py-2.5 text-base outline-none focus:border-marca" />
                    <div className="flex gap-2">
                      {[["Amanhã", 1], ["Em 3 dias", 3], ["1 semana", 7]].map(([r, n]) => (
                        <button key={r} onClick={() => setQuando(dias(n as number))}
                          className={`flex-1 rounded-xl border py-2 text-sm ${quando === dias(n as number) ? "border-marca bg-marca/15 font-semibold" : "border-borda"}`}>{r}</button>
                      ))}
                    </div>
                  </div>
                )}

                <button onClick={salvar} disabled={pendente}
                  className="mt-5 w-full rounded-2xl bg-texto py-3.5 font-semibold text-white active:scale-[.98] disabled:opacity-60">
                  {pendente ? "Salvando…" : "Salvar"}
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
