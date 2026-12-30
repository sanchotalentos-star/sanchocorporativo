"use client";
import Link from "next/link";
import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { desmarcarEvento, marcarEvento } from "@/app/(app)/eventos/acoes";

export function AcoesEvento({ eventoId, edicao, ocasiao, status }: { eventoId: string; edicao: string; ocasiao: string; status: "prospectado" | "pulado" | null }) {
  const router = useRouter();
  const [pendente, iniciar] = useTransition();
  const fazer = (f: () => Promise<unknown>) => iniciar(async () => { await f(); router.refresh(); });
  if (status) return (
    <span className="flex flex-wrap items-center gap-2 text-xs">
      <span className={`rounded-full px-2 py-0.5 font-semibold ${status === "prospectado" ? "bg-farol-verde/15 text-farol-verde" : "bg-borda text-suave"}`}>{status === "prospectado" ? "✓ Prospectado" : "Pulado"}</span>
      <button type="button" disabled={pendente} onClick={() => fazer(() => desmarcarEvento(eventoId, edicao))} className="text-suave underline">desfazer</button>
    </span>
  );
  return (
    <span className="flex flex-wrap gap-2 text-sm">
      <Link href={`/prospeccao?ocasiao=${encodeURIComponent(ocasiao)}`} className="rounded-lg bg-texto px-3 py-1.5 font-semibold text-white">Buscar empresas</Link>
      <button type="button" disabled={pendente} onClick={() => fazer(() => marcarEvento(eventoId, edicao, "prospectado"))} className="rounded-lg border border-borda px-3 py-1.5 font-semibold">Prospectei</button>
      <button type="button" disabled={pendente} onClick={() => fazer(() => marcarEvento(eventoId, edicao, "pulado"))} className="px-2 py-1.5 text-suave underline">Pular</button>
    </span>
  );
}
