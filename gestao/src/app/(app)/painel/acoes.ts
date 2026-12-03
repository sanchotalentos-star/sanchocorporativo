"use server";
import { revalidatePath } from "next/cache";
import { sincronizarRD } from "@/lib/rd/sincronizar";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { agenteAtual } from "@/lib/supabase/server";

export async function sincronizarAgora(): Promise<{ ok: boolean; mensagem: string }> {
  const ag = await agenteAtual();
  if (ag?.papel !== "gestor") return { ok: false, mensagem: "Só a gestão pode sincronizar." };
  if (!process.env.RD_STATION_TOKEN) return { ok: false, mensagem: "RD_STATION_TOKEN não configurado no servidor." };
  const r = await sincronizarRD(supabaseAdmin(), "manual");
  revalidatePath("/", "layout");
  return r.ok
    ? { ok: true, mensagem: `Atualizado: ${r.contagens.negociacoes ?? 0} negociações, ${r.contagens.empresas ?? 0} empresas, ${r.contagens.tarefas ?? 0} tarefas.` }
    : { ok: false, mensagem: `Falhou: ${r.erro.slice(0, 160)}` };
}
