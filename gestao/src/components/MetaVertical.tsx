"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { salvarMetaVertical } from "@/app/(app)/receita/acoes";

export function MetaVertical({ competencia, vertical, valor }: { competencia: string; vertical: string; valor: number | null }) {
  const router = useRouter();
  const [editando, setEditando] = useState(false);
  const [v, setV] = useState(valor === null ? "" : String(valor));
  const [pendente, iniciar] = useTransition();
  if (!editando) return (
    <button type="button" onClick={() => setEditando(true)} className="text-xs text-marca-escura underline">
      {valor === null ? "definir meta" : "✎ meta"}
    </button>
  );
  return (
    <span className="inline-flex items-center gap-1">
      <input inputMode="decimal" value={v} onChange={(e) => setV(e.target.value)} placeholder="R$" className="w-24 rounded-lg border border-borda px-2 py-1 text-xs tabular-nums" />
      <button type="button" disabled={pendente} onClick={() => iniciar(async () => {
        const n = v.trim() === "" ? null : Number(v.replace(/\./g, "").replace(",", "."));
        const r = await salvarMetaVertical(competencia, vertical, n);
        if (r.ok) { setEditando(false); router.refresh(); }
      })} className="rounded-lg bg-texto px-2 py-1 text-xs font-semibold text-white">ok</button>
    </span>
  );
}
