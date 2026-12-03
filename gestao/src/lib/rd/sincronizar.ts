/**
 * Sincronização RD Station CRM → Supabase (somente leitura no RD).
 * Ordem: usuários → funis/etapas → empresas → negociações → tarefas concluídas.
 * Incremental: negociações e tarefas são lidas das mais recentes para as mais antigas
 * até passar da última sincronização (com 1 dia de folga).
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { rdGet } from "./cliente";
import { mapearDeal, normalizar, tipoAtividadeDeTarefa, type MapeamentoRD, type Obj, type TalentoRef } from "./mapear";

type Contagens = Record<string, number>;
const espera = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function paginas(caminho: string, chave: string, params: Record<string, string | number>, parar?: (item: Obj) => boolean) {
  const todos: Obj[] = [];
  for (let page = 1; page <= 50; page++) {
    const r = await rdGet<Obj | Obj[]>(caminho, { ...params, page, limit: 200 });
    const itens: Obj[] = Array.isArray(r) ? r : r[chave] ?? [];
    for (const i of itens) {
      if (parar?.(i)) return todos;
      todos.push(i);
    }
    if (Array.isArray(r) || !r.has_more || !itens.length) break;
    await espera(550);
  }
  return todos;
}

async function emLotes<T>(itens: T[], fn: (lote: T[]) => PromiseLike<{ error: unknown }>, tam = 500) {
  for (let i = 0; i < itens.length; i += tam) {
    const { error } = await fn(itens.slice(i, i + tam));
    if (error) throw new Error(JSON.stringify(error));
  }
}

/** Impressão digital das regras de mapeamento (config + agentes + talentos/apelidos). */
function hashRegras(...partes: unknown[]): number {
  const txt = JSON.stringify(partes);
  let h = 5381;
  for (let i = 0; i < txt.length; i++) h = ((h << 5) + h + txt.charCodeAt(i)) | 0;
  return h >>> 0;
}

export async function sincronizarRD(sb: SupabaseClient, disparo: "agendado" | "manual" = "agendado", opcoes: { completa?: boolean } = {}) {
  const { data: exec } = await sb.from("sync_execucoes").insert({ disparo }).select("id").single();
  const c: Contagens = {};
  try {
    const [{ data: ultima }, { data: conf }, { data: agsRegra }, { data: talsRegra }] = await Promise.all([
      sb.from("sync_execucoes").select("iniciada_em, contagens")
        .is("erro", null).not("finalizada_em", "is", null).order("iniciada_em", { ascending: false }).limit(1).maybeSingle(),
      sb.from("configuracoes").select("valor").eq("chave", "mapeamento_rd").maybeSingle(),
      sb.from("agentes").select("rd_nome_agente, rd_user_id").order("rd_nome_agente"),
      sb.from("talentos").select("nome, apelidos, ativo").order("nome"),
    ]);
    const mapeamento = (conf?.valor ?? {}) as MapeamentoRD;
    // Se as regras mudaram desde a última sincronização, reprocessa tudo (não só o que mudou no RD).
    c.regras = hashRegras(mapeamento, agsRegra, talsRegra);
    const regrasMudaram = (ultima?.contagens as Contagens | null)?.regras !== c.regras;
    c.completa = opcoes.completa || regrasMudaram || !ultima ? 1 : 0;
    const desde = !c.completa && ultima ? new Date(new Date(ultima.iniciada_em).getTime() - 86400000) : null;

    // 1. Usuários
    const usuarios: Obj[] = (await rdGet<Obj>("/users")).users ?? [];
    await emLotes(usuarios.map((u) => ({ rd_id: String(u.id ?? u._id), nome: u.name, email: u.email, ativo: u.active !== false, sincronizado_em: new Date().toISOString() })),
      (l) => sb.from("rd_usuarios").upsert(l));
    c.usuarios = usuarios.length;

    // 2. Funis e etapas (probabilidade e fase da cascata são do sistema: não sobrescrever)
    const funis: Obj[] = await rdGet<Obj[]>("/deal_pipelines");
    await emLotes(funis.map((f) => ({ rd_id: String(f.id), nome: f.name })), (l) => sb.from("funis").upsert(l));
    const etapas = funis.flatMap((f) => (f.deal_stages ?? []).map((e: Obj) => ({ rd_id: String(e.id ?? e._id), funil_rd_id: String(f.id), nome: e.name, ordem: e.order ?? null })));
    for (const e of etapas) {
      const { error } = await sb.from("funil_etapas").upsert(e, { onConflict: "rd_id", ignoreDuplicates: false });
      if (error) throw new Error(JSON.stringify(error));
    }
    c.etapas = etapas.length;

    // mapa de agentes
    // A conta da Sancho usa um único usuário no RD: o agente vem do campo "Agente" da negociação.
    const { data: ags } = await sb.from("agentes").select("id, rd_user_id, rd_nome_agente");
    const agentePorRdUser = new Map((ags ?? []).filter((a) => a.rd_user_id).map((a) => [a.rd_user_id as string, a.id as string]));
    const agentePorNomeRD = new Map((ags ?? []).filter((a) => a.rd_nome_agente).map((a) => [normalizar(a.rd_nome_agente as string), a.id as string]));

    // 3. Empresas
    const orgs = await paginas("/organizations", "organizations", { order: "updated_at", direction: "desc" },
      desde ? (o) => !!o.updated_at && new Date(o.updated_at) < desde : undefined);
    await emLotes(orgs.map((o) => {
      const dono = o.user?.id ?? o.user_id ?? null;
      return {
        rd_id: String(o.id ?? o._id), nome: o.name, segmento: o.organization_segments?.[0]?.name ?? null,
        rd_dono_id: dono ? String(dono) : null, // dono_agente_id: calculado por recalcular_donos_clientes()
        criado_rd_em: o.created_at ?? null, raw: o, sincronizado_em: new Date().toISOString(),
      };
    }), (l) => sb.from("clientes").upsert(l, { onConflict: "rd_id" }));
    c.empresas = orgs.length;

    // 4. Negociações
    const deals = await paginas("/deals", "deals", { order: "updated_at", direction: "desc" },
      desde ? (d) => !!d.updated_at && new Date(d.updated_at) < desde : undefined);
    const orgIds = [...new Set(deals.map((d) => String(d.organization?.id ?? "")).filter(Boolean))];
    const clientePorRd = new Map<string, string>();
    for (let i = 0; i < orgIds.length; i += 300) {
      const { data } = await sb.from("clientes").select("id, rd_id").in("rd_id", orgIds.slice(i, i + 300));
      (data ?? []).forEach((x) => clientePorRd.set(x.rd_id, x.id));
    }
    const { data: tals } = await sb.from("talentos").select("id, nome, apelidos").eq("ativo", true);
    const ctx = { agentePorNomeRD, agentePorRdUser, clientePorRd, talentos: (tals ?? []) as TalentoRef[], mapeamento };
    const linhas = deals.map((d) => mapearDeal(d, ctx));

    // detectar mudança de etapa (histórico + etapa_desde)
    const atuais = new Map<string, { id: string; etapa_rd_id: string | null; etapa_desde: string | null }>();
    for (let i = 0; i < linhas.length; i += 300) {
      const { data } = await sb.from("oportunidades").select("id, rd_id, etapa_rd_id, etapa_desde").in("rd_id", linhas.slice(i, i + 300).map((l) => l.rd_id));
      (data ?? []).forEach((x) => atuais.set(x.rd_id, x));
    }
    const agora = new Date().toISOString();
    const mudaram: string[] = [];
    const comEtapa = linhas.map((l) => {
      const ant = atuais.get(l.rd_id);
      const mudou = !ant || ant.etapa_rd_id !== l.etapa_rd_id;
      if (mudou && l.etapa_rd_id) mudaram.push(l.rd_id);
      return { ...l, etapa_desde: mudou ? (ant ? agora : l.criada_rd_em ?? agora) : ant!.etapa_desde };
    });
    await emLotes(comEtapa, (l) => sb.from("oportunidades").upsert(l, { onConflict: "rd_id" }));
    if (mudaram.length) {
      const ids = new Map<string, string>();
      for (let i = 0; i < mudaram.length; i += 300) {
        const { data } = await sb.from("oportunidades").select("id, rd_id, etapa_rd_id, etapa_desde").in("rd_id", mudaram.slice(i, i + 300));
        (data ?? []).forEach((x) => ids.set(x.rd_id, JSON.stringify(x)));
      }
      await emLotes([...ids.values()].map((s) => JSON.parse(s)).map((x) => ({ oportunidade_id: x.id, etapa_rd_id: x.etapa_rd_id, entrou_em: x.etapa_desde })),
        (l) => sb.from("oportunidade_etapas_hist").insert(l));
    }
    c.negociacoes = linhas.length;
    const { data: donos } = await sb.rpc("recalcular_donos_clientes");
    c.donos_atualizados = Number(donos ?? 0);
    c.mudancas_etapa = mudaram.length;

    // 5. Tarefas: pendentes viram agenda de follow-up; concluídas contam como atividade.
    //    Responsável = agente da negociação (a conta tem um usuário só).
    const tarefas = await paginas("/tasks", "tasks", {});
    const { data: opsRd } = await sb.from("oportunidades").select("id, rd_id, cliente_id, agente_id")
      .in("rd_id", [...new Set(tarefas.map((t) => String(t.deal_id ?? t.deal?.id ?? "")).filter(Boolean))].slice(0, 1000));
    const opPorRd = new Map((opsRd ?? []).map((o) => [o.rd_id, o]));
    const linhasTarefa = tarefas.map((t) => {
      const users: Obj[] = t.users ?? (t.user ? [t.user] : []);
      const dono = users[0]?.id ?? users[0]?._id;
      const op = opPorRd.get(String(t.deal_id ?? t.deal?.id ?? ""));
      return {
        rd_id: String(t.id ?? t._id),
        oportunidade_id: op?.id ?? null,
        cliente_id: op?.cliente_id ?? null,
        agente_id: op?.agente_id ?? (dono ? agentePorRdUser.get(String(dono)) ?? null : null),
        tipo: t.type ?? null, assunto: t.subject ?? null, vence_em: t.date ?? null,
        concluida: !!t.done, concluida_em: t.done_date ?? null, raw: t, sincronizado_em: agora,
      };
    });
    await emLotes(linhasTarefa, (l) => sb.from("rd_tarefas").upsert(l, { onConflict: "rd_id" }));
    const ativ = linhasTarefa.filter((t) => t.agente_id && t.concluida_em).map((t) => ({
      agente_id: t.agente_id, tipo: tipoAtividadeDeTarefa(t.tipo), oportunidade_id: t.oportunidade_id,
      cliente_id: t.cliente_id,
      resultado: t.assunto, ocorrida_em: t.concluida_em, fonte: "rd", rd_tarefa_id: t.rd_id,
    }));
    await emLotes(ativ, (l) => sb.from("atividades").upsert(l, { onConflict: "rd_tarefa_id" }));
    c.tarefas = linhasTarefa.length;

    await sb.from("sync_execucoes").update({ finalizada_em: new Date().toISOString(), contagens: c }).eq("id", exec!.id);
    return { ok: true as const, contagens: c };
  } catch (e) {
    const erro = (e as Error).message;
    await sb.from("sync_execucoes").update({ finalizada_em: new Date().toISOString(), contagens: c, erro }).eq("id", exec!.id);
    return { ok: false as const, erro, contagens: c };
  }
}
