"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Logo } from "./Logo";

const ITENS = [
  { href: "/hoje", rotulo: "Hoje", icone: "M3 12l9-9 9 9M5 10v10h14V10" },
  { href: "/pipeline", rotulo: "Pipeline", icone: "M4 5h4v14H4zM10 5h4v9h-4zM16 5h4v5h-4z" },
  { href: "/carteira", rotulo: "Carteira", icone: "M4 7h16v12H4zM9 7V5h6v2" },
  { href: "/mais", rotulo: "Mais", icone: "M5 12h.01M12 12h.01M19 12h.01" },
];

function Icone({ d }: { d: string }) {
  return (
    <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={d} />
    </svg>
  );
}

export function Navegacao({ gestor, supervisao = gestor }: { gestor: boolean; supervisao?: boolean }) {
  const rota = usePathname();
  const painel = { href: "/painel", rotulo: "Painel", icone: "M4 20V10M10 20V4M16 20v-7M22 20H2" };
  const itens = gestor
    ? [painel, ...ITENS.slice(0, 3), { href: "/metas", rotulo: "Metas", icone: "" }, ITENS[3]]
    : supervisao ? [painel, ...ITENS] : ITENS;
  const ativo = (h: string) => rota.startsWith(h);

  return (
    <>
      {/* Topo (desktop) */}
      <header className="hidden md:flex items-center gap-8 bg-texto text-white px-8 h-14">
        <Logo className="h-5 w-auto" />
        <nav className="flex gap-1">
          {itens.map((i) => (
            <Link key={i.href} href={i.href} className={`px-3 py-1.5 rounded-lg text-sm ${ativo(i.href) ? "bg-white/15 text-marca" : "text-white/80 hover:text-white"}`}>
              {i.rotulo}
            </Link>
          ))}
        </nav>
      </header>

      {/* Barra inferior (celular) com botão central de lançamento rápido */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-20 bg-superficie border-t border-borda pb-[env(safe-area-inset-bottom)]">
        <div className="grid grid-cols-5 items-end h-16">
          {ITENS.slice(0, 2).map((i) => <ItemNav key={i.href} {...i} ativo={ativo(i.href)} />)}
          <Link href="/hoje?lancar=1" aria-label="Lançar atividade"
            onClick={(e) => { if (rota.startsWith("/hoje")) { e.preventDefault(); window.dispatchEvent(new Event("abrir-lancamento")); } }}
            className="mx-auto -mt-6 h-14 w-14 rounded-full bg-marca text-texto grid place-items-center shadow-lg active:scale-95">
            <svg viewBox="0 0 24 24" className="h-7 w-7" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round"><path d="M12 5v14M5 12h14" /></svg>
          </Link>
          {(gestor ? [itens[0], ITENS[3]] : ITENS.slice(2)).map((i) => <ItemNav key={i.href} {...i} ativo={ativo(i.href)} />)}
        </div>
      </nav>
    </>
  );
}

function ItemNav({ href, rotulo, icone, ativo }: { href: string; rotulo: string; icone: string; ativo: boolean }) {
  return (
    <Link href={href} className={`flex flex-col items-center justify-center gap-0.5 h-full text-[11px] ${ativo ? "text-marca-escura font-semibold" : "text-suave"}`}>
      <Icone d={icone} />
      {rotulo}
    </Link>
  );
}
