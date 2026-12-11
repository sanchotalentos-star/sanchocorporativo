/**
 * Gera supabase/seed/01_talentos_privado.sql a partir de data/Cast_Sancho_SERVICOS.xlsx.
 * O arquivo gerado contém cachês e fica fora do git (ver .gitignore).
 *
 *   npx tsx scripts/gerar-seed-talentos.ts [caminho.xlsx]
 */
import * as XLSX from "xlsx";
import { writeFileSync } from "node:fs";

const arquivo = process.argv[2] ?? "data/Cast_Sancho_SERVICOS.xlsx";

// coluna da planilha -> enum tipo_servico
export const COLUNAS_SERVICO: Record<string, string> = {
  "Palestra": "palestra",
  "Mestre De Cerimônias": "mestre_cerimonias",
  "Treinamento": "treinamento",
  "Pocket Show": "pocket_show",
  "Stand Up Corporativo (1H)": "stand_up",
  "Publicidade": "publicidade",
  "Insert Youtube": "insert_youtube",
  "Rede Social": "rede_social",
  "Stories": "stories",
};

const CAMPOS: Record<string, string> = {
  "Área Principal": "area_principal",
  "Especialidades": "especialidades",
  "Público Ideal": "publico_ideal",
  "Tom": "tom",
  "Custo-Benefício": "custo_beneficio",
  "Onde Funciona Melhor": "onde_funciona",
  "Onde Evitar": "onde_evitar",
  "Proposta de Valor": "proposta_valor",
  "Tags de Busca": "tags",
  "Resumo do Agenciado": "resumo",
  "Resumo do Conteúdo": "resumo_conteudo",
};

const q = (v: unknown) =>
  v === null || v === undefined || String(v).trim() === ""
    ? "null"
    : `'${String(v).trim().replace(/\s+/g, " ").replace(/[,|]\s*$/, "").replace(/'/g, "''")}'`;

const wb = XLSX.readFile(arquivo);
const linhas = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets[wb.SheetNames[0]], { defval: null });

const out: string[] = ["-- GERADO por scripts/gerar-seed-talentos.ts — NÃO versionar (contém cachês)", "begin;"];
let nTal = 0, nServ = 0;
for (const bruta of linhas) {
  const l = Object.fromEntries(Object.entries(bruta).map(([k, v]) => [k.trim(), v]));
  const nome = l["Nome"];
  if (!nome) continue;
  nTal++;
  const cols = ["nome", ...Object.values(CAMPOS)];
  const vals = [q(nome), ...Object.keys(CAMPOS).map((k) => q(l[k]))];
  const upd = cols.slice(1).map((c) => `${c} = excluded.${c}`).join(", ");
  out.push(`insert into talentos (${cols.join(", ")}) values (${vals.join(", ")}) on conflict (nome) do update set ${upd}, atualizado_em = now();`);
  for (const [col, servico] of Object.entries(COLUNAS_SERVICO)) {
    const v = Number(l[col]);
    if (!l[col] || !Number.isFinite(v) || v <= 0) continue;
    nServ++;
    out.push(
      `insert into talento_servicos (talento_id, servico, cache_referencia) select id, '${servico}', ${v} from talentos where nome = ${q(nome)} on conflict (talento_id, servico) do update set cache_referencia = excluded.cache_referencia;`,
    );
  }
}
out.push("commit;");
writeFileSync("supabase/seed/01_talentos_privado.sql", out.join("\n") + "\n");
console.log(`${nTal} talentos, ${nServ} serviços com cachê -> supabase/seed/01_talentos_privado.sql`);
