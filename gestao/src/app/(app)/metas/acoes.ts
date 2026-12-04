"use server";
import { revalidatePath } from "next/cache";
import { agenteAtual, supabaseServidor } from "@/lib/supabase/server";

const num = (v: FormDataEntryValue | null) => {
  if (v === null || String(v).trim() === "") return null;
  const n = Number(String(v).replace(/\./g, "").replace(",", "."));
  return Number.isFinite(n) && n >= 0 ? n : null;
};

/** Campos: m|<agente ou coletiva>|<metrica>|<base|desafio|superacao> */
export async function salvarMetas(form: FormData) {
  const eu = await agenteAtual();
  if (eu?.papel !== "gestor") throw new Error("Só a gestão define metas.");
  const periodo = String(form.get("periodo")) as "semana" | "mes";
  const inicio = String(form.get("inicio"));
  const grupos = new Map<string, { agente_id: string | null; metrica: string; base: number | null; desafio: number | null; superacao: number | null }>();
  for (const [k, v] of form.entries()) {
    const [pre, ag, metrica, nivel] = k.split("|");
    if (pre !== "m") continue;
    const chave = ag + "|" + metrica;
    const g = grupos.get(chave) ?? { agente_id: ag === "coletiva" ? null : ag, metrica, base: null, desafio: null, superacao: null };
    g[nivel as "base" | "desafio" | "superacao"] = num(v);
    grupos.set(chave, g);
  }
  const sb = await supabaseServidor();
  for (const g of grupos.values()) {
    let del = sb.from("metas").delete().eq("metrica", g.metrica).eq("periodo", periodo).eq("inicio", inicio);
    del = g.agente_id ? del.eq("agente_id", g.agente_id) : del.is("agente_id", null);
    await del;
    if (g.base === null) continue; // meta apagada
    const { error } = await sb.from("metas").insert({
      agente_id: g.agente_id, metrica: g.metrica, periodo, inicio,
      valor_base: g.base, valor_desafio: g.desafio, valor_superacao: g.superacao, definida_por: eu.id,
    });
    if (error) throw new Error(error.message);
  }
  await sb.from("audit_log").insert({ entidade: "metas", acao: "salvar", diff: { periodo, inicio, qtd: grupos.size }, usuario_id: eu.id });
  revalidatePath("/", "layout");
}

export async function copiarMetas(form: FormData) {
  const eu = await agenteAtual();
  if (eu?.papel !== "gestor") throw new Error("Só a gestão define metas.");
  const periodo = String(form.get("periodo"));
  const de = String(form.get("de"));
  const para = String(form.get("para"));
  const sb = await supabaseServidor();
  const { data } = await sb.from("metas").select("agente_id, metrica, valor_base, valor_desafio, valor_superacao").eq("periodo", periodo).eq("inicio", de);
  if (data?.length) {
    await sb.from("metas").upsert(data.map((m) => ({ ...m, periodo, inicio: para, definida_por: eu.id })), { onConflict: "agente_id,metrica,periodo,inicio" });
  }
  revalidatePath("/", "layout");
}

/** Gestor define quais indicadores cada agente acompanha (semana e mês). */
export async function salvarIndicadores(rdNome: string, semana: string[], mes: string[]): Promise<{ ok: boolean; erro?: string }> {
  const eu = await agenteAtual();
  if (eu?.papel !== "gestor") return { ok: false, erro: "Só a gestão define indicadores." };
  if (!semana.length && !mes.length) return { ok: false, erro: "Escolha ao menos um indicador." };
  const sb = await supabaseServidor();
  const { data: validas } = await sb.from("metricas").select("codigo");
  const ok = new Set((validas ?? []).map((m) => m.codigo));
  const limpa = (l: string[]) => [...new Set(l)].filter((c) => ok.has(c));
  const { data: conf } = await sb.from("configuracoes").select("valor").eq("chave", "metricas_por_agente").maybeSingle();
  const atual = (conf?.valor ?? {}) as Record<string, { semana?: string[]; mes?: string[] }>;
  const novo = { ...atual, [rdNome]: { semana: limpa(semana), mes: limpa(mes) } };
  const { error } = await sb.from("configuracoes").upsert({ chave: "metricas_por_agente", valor: novo });
  if (error) return { ok: false, erro: error.message };
  await sb.from("audit_log").insert({ entidade: "configuracoes", entidade_id: "metricas_por_agente", acao: "editar_indicadores",
    diff: { agente: rdNome, antes: atual[rdNome] ?? null, depois: novo[rdNome] }, usuario_id: eu.id });
  revalidatePath("/", "layout");
  return { ok: true };
}
