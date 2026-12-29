"use client";
import { useState } from "react";

export function CopiarTexto({ texto, rotulo = "Copiar resumo para o WhatsApp" }: { texto: string; rotulo?: string }) {
  const [ok, setOk] = useState(false);
  return (
    <div className="flex flex-wrap gap-2 print:hidden">
      <button type="button" onClick={async () => { await navigator.clipboard.writeText(texto); setOk(true); setTimeout(() => setOk(false), 2000); }}
        className="rounded-xl bg-texto px-3 py-2 text-sm font-semibold text-white">{ok ? "✓ Copiado" : rotulo}</button>
      <button type="button" onClick={() => window.print()} className="rounded-xl border border-borda bg-superficie px-3 py-2 text-sm">Imprimir / salvar PDF</button>
    </div>
  );
}
