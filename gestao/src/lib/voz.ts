import { z } from "zod";

/** Pacote que o artefato "Sancho · Entrada por voz" monta e manda para /voz#v=<base64url>. */
export const TIPOS_ATIVIDADE_VOZ = [
  "ligacao", "ligacao_efetiva", "whatsapp", "email", "followup", "reuniao_agendada",
  "reuniao_realizada", "briefing", "indicacao_solicitada", "indicacao_recebida", "cliente_reativado",
  "empresa_mapeada", "decisor_identificado", "portfolio_enviado", "data_reservada", "evento_networking",
  "roteiro_enviado", "gravacao_realizada", "entrega_realizada", "conteudo_publicado", "pos_venda",
] as const;

const txt = (max: number) => z.string().trim().max(max).optional().nullable().transform((v) => v || null);
const data = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable().transform((v) => v || null);

export const ItemVoz = z.discriminatedUnion("t", [
  z.object({
    t: z.literal("atividade"), tipo: z.enum(TIPOS_ATIVIDADE_VOZ), cliente: txt(160), resultado: txt(1000),
    proximo_passo: txt(500), proximo_passo_em: data, no_prazo: z.boolean().optional().nullable(),
  }),
  z.object({ t: z.literal("lead"), empresa: txt(160), contato: txt(160), canal: txt(40), interesse: txt(1000), talento: txt(120) }),
  z.object({ t: z.literal("plano"), acao: z.string().trim().min(3).max(500), responsavel: txt(80), prazo: data, tema: txt(120) }),
  z.object({ t: z.literal("ata"), rito: z.enum(["semanal", "quinzenal", "diario"]).default("semanal"), data: data, texto: z.string().trim().min(3).max(20000) }),
]);
export type ItemVoz = z.infer<typeof ItemVoz>;

export const PacoteVoz = z.object({ v: z.literal(1), itens: z.array(ItemVoz).min(1).max(40), transcricao: txt(20000) });
export type PacoteVoz = z.infer<typeof PacoteVoz>;

export function decodificarPacote(fragmento: string): { ok: true; pacote: PacoteVoz } | { ok: false; erro: string } {
  const bruto = fragmento.replace(/^#/, "").replace(/^v=/, "");
  if (!bruto) return { ok: false, erro: "Nenhum registro recebido." };
  try {
    const b64 = bruto.replace(/-/g, "+").replace(/_/g, "/");
    const bin = atob(b64 + "===".slice((b64.length + 3) % 4));
    const json = new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
    const r = PacoteVoz.safeParse(JSON.parse(json));
    return r.success ? { ok: true, pacote: r.data } : { ok: false, erro: "Registro em formato inválido." };
  } catch {
    return { ok: false, erro: "Não foi possível ler o registro." };
  }
}

/** Normaliza nomes para comparação (sem acento, minúsculas, sem pontuação). */
export const normalizar = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();

/** Encontra o registro cujo nome melhor corresponde ao falado: exato, depois começa com, depois contém. */
export function casarNome<T extends { nome: string }>(falado: string | null | undefined, lista: T[]): T | null {
  if (!falado) return null;
  const f = normalizar(falado);
  if (f.length < 2) return null;
  const n = lista.map((x) => ({ x, n: normalizar(x.nome) }));
  return n.find((e) => e.n === f)?.x ?? n.find((e) => e.n.startsWith(f + " ") || e.n.split(" ")[0] === f)?.x
    ?? (f.length >= 4 ? n.find((e) => e.n.includes(f))?.x : undefined)
    // o falado contém o nome cadastrado ("Grupo Comercial Maia" → "Comercial Maia"): o mais longo vence
    ?? n.filter((e) => e.n.length >= 5 && ` ${f} `.includes(` ${e.n} `)).sort((a, b) => b.n.length - a.n.length)[0]?.x ?? null;
}
