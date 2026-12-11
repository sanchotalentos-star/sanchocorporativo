/**
 * Fase 0 — Inspeção da conta RD Station CRM (somente leitura).
 * Gera rd-inspecao/ (fora do git, contém dados reais):
 *   - relatorio.md  : usuários, funis/etapas, fontes, motivos de perda,
 *                     campos personalizados com taxa de preenchimento e exemplos
 *   - amostras/*.json : respostas brutas para conferência
 *
 *   RD_STATION_TOKEN=... npx tsx scripts/rd-inspecionar.ts
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { rdGet, rdListarTudo } from "../src/lib/rd/cliente";

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- respostas livres da API do RD
type Obj = Record<string, any>;
const DIR = "rd-inspecao";
mkdirSync(`${DIR}/amostras`, { recursive: true });
const salvar = (nome: string, dados: unknown) =>
  writeFileSync(`${DIR}/amostras/${nome}.json`, JSON.stringify(dados, null, 2));

async function tentar<T>(nome: string, fn: () => Promise<T>): Promise<T | null> {
  try {
    const r = await fn();
    salvar(nome, r);
    return r;
  } catch (e) {
    console.warn(`! ${nome}: ${(e as Error).message}`);
    return null;
  }
}

const md: string[] = [];
const h = (s: string) => md.push(`\n## ${s}\n`);
const tabela = (cab: string[], linhas: (string | number | null | undefined)[][]) => {
  md.push(`| ${cab.join(" | ")} |`, `|${cab.map(() => "---").join("|")}|`);
  for (const l of linhas) md.push(`| ${l.map((c) => String(c ?? "—").replace(/\|/g, "/").replace(/\n/g, " ")).join(" | ")} |`);
};

async function main() {
  md.push(`# Inspeção RD Station CRM — ${new Date().toLocaleString("pt-BR")}`);

  const eu = await tentar("token_check", () => rdGet<Obj>("/token/check"));
  if (eu) md.push(`\nToken pertence a: **${eu.name ?? eu.email ?? JSON.stringify(eu).slice(0, 80)}**`);

  const usuarios = (await tentar("users", () => rdGet<Obj>("/users")))?.users ?? [];
  h(`Usuários (${usuarios.length}) → agentes do sistema`);
  tabela(["rd_id", "nome", "e-mail", "ativo", "papel sugerido"], usuarios.map((u: Obj) => [u.id, u.name, u.email, u.active ?? u.hidden === false, ""]));

  const funis = (await tentar("deal_pipelines", () => rdGet<Obj[]>("/deal_pipelines"))) ?? [];
  const etapasResp = await tentar("deal_stages", () => rdGet<Obj>("/deal_stages", { limit: 200 }));
  const etapas: Obj[] = etapasResp?.deal_stages ?? funis.flatMap((f: Obj) => f.deal_stages ?? []);
  h(`Funis e etapas`);
  for (const f of funis) {
    md.push(`\n**${f.name}** (\`${f.id}\`)\n`);
    const doFunil = etapas.filter((e) => (e.deal_pipeline?.id ?? e.deal_pipeline_id) === f.id);
    tabela(["ordem", "etapa", "rd_id", "probabilidade sugerida", "fase da cascata sugerida"],
      (doFunil.length ? doFunil : f.deal_stages ?? []).map((e: Obj) => [e.order, e.name, e.id, "", ""]));
  }

  const fontes = (await tentar("deal_sources", () => rdGet<Obj>("/deal_sources")))?.deal_sources ?? [];
  h(`Fontes de negociação (${fontes.length}) → origem (ativo / inbound / indicação)`);
  tabela(["rd_id", "fonte", "origem sugerida"], fontes.map((f: Obj) => [f.id, f.name, sugerirOrigem(f.name)]));

  const motivos = (await tentar("deal_lost_reasons", () => rdGet<Obj>("/deal_lost_reasons")))?.deal_lost_reasons ?? [];
  h(`Motivos de perda (${motivos.length})`);
  tabela(["rd_id", "motivo"], motivos.map((m: Obj) => [m.id, m.name]));

  const campos = (await tentar("custom_fields", () => rdGet<Obj>("/custom_fields")))?.custom_fields ?? [];

  // Amostra de negociações (as mais recentes) para medir preenchimento dos campos
  const deals = await rdListarTudo<Obj>("/deals", "deals", { order: "updated_at", direction: "desc" }, 3);
  salvar("deals_amostra", deals.slice(0, 20));
  h(`Campos personalizados (${campos.length}) — preenchimento em ${deals.length} negociações recentes`);
  const preench = new Map<string, { n: number; exemplos: Set<string> }>();
  for (const d of deals) {
    for (const c of d.deal_custom_fields ?? []) {
      const id = c.custom_field_id ?? c.custom_field?._id ?? c.custom_field?.id;
      if (c.value === null || c.value === "" || c.value === undefined) continue;
      const p = preench.get(id) ?? { n: 0, exemplos: new Set() };
      p.n++;
      if (p.exemplos.size < 3) p.exemplos.add(String(Array.isArray(c.value) ? c.value.join(", ") : c.value).slice(0, 40));
      preench.set(id, p);
    }
  }
  tabela(["entidade", "rótulo", "tipo", "rd_id", "% preenchido", "exemplos", "→ campo do sistema"],
    campos.map((c: Obj) => {
      const id = c._id ?? c.id;
      const p = preench.get(id);
      const pct = c.for === "deal" && deals.length ? Math.round(((p?.n ?? 0) / deals.length) * 100) + "%" : "—";
      return [c.for, c.label, c.type, id, pct, p ? [...p.exemplos].join(" ; ") : "", sugerirCampo(c.label)];
    }));

  h(`Volume`);
  const total = async (caminho: string) =>
    (await rdGet<Obj>(caminho, { limit: 1 }).catch(() => null))?.total ?? "?";
  tabela(["entidade", "total"], [
    ["negociações", await total("/deals")],
    ["empresas", await total("/organizations")],
    ["contatos", await total("/contacts")],
  ]);
  await tentar("organizations_amostra", () => rdGet<Obj>("/organizations", { limit: 5 }));
  await tentar("contacts_amostra", () => rdGet<Obj>("/contacts", { limit: 5 }));
  await tentar("tasks_amostra", () => rdGet<Obj>("/tasks", { limit: 20 }));
  await tentar("activities_amostra", () => rdGet<Obj>("/activities", { limit: 20 }));

  const porStatus = { abertas: 0, ganhas: 0, perdidas: 0 };
  for (const d of deals) {
    if (d.win === true) porStatus.ganhas++;
    else if (d.win === false) porStatus.perdidas++;
    else porStatus.abertas++;
  }
  md.push(`\nAmostra (${deals.length} negociações mais recentes): ${porStatus.abertas} abertas, ${porStatus.ganhas} ganhas, ${porStatus.perdidas} perdidas.`);

  writeFileSync(`${DIR}/relatorio.md`, md.join("\n") + "\n");
  console.log(`OK -> ${DIR}/relatorio.md`);
}

function sugerirOrigem(nome = ""): string {
  const n = nome.toLowerCase();
  if (/indica/.test(n)) return "indicacao";
  if (/prospec|ativ|outbound|liga|linkedin|evento/.test(n)) return "ativo";
  if (/site|insta|whats|inbound|org[aâ]nic|e-?mail|agenciad|passiv|google/.test(n)) return "inbound";
  return "?";
}

function sugerirCampo(rotulo = ""): string {
  const n = rotulo.toLowerCase();
  if (/data.*evento|evento.*data/.test(n)) return "oportunidades.data_evento";
  if (/agenciad|talento|palestrante|artista/.test(n)) return "oportunidades.talento_id";
  if (/servi[cç]o|produto|formato/.test(n)) return "oportunidades.servico";
  if (/cidade|local/.test(n)) return "campos_personalizados (só exibir)";
  return "";
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
