import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";

/**
 * Agente de Inteligência de Mercado (prospecção ativa).
 * Pesquisa na internet com a busca do Claude e devolve oportunidades estruturadas,
 * sempre com fontes. Só dados profissionais públicos (LGPD): nunca inventa contato.
 */

export type FiltrosBusca = {
  servico: string;      // palestra, mestre de cerimônias, show musical, intervenção artística, publicidade…
  segmento: string;     // indústria, saúde, varejo…
  regiao: string;       // ex.: Fortaleza e Ceará
  ocasiao: string;      // convenção de vendas, SIPAT, fim de ano…
  talento?: string;     // talento específico do cast (opcional)
  quantidade?: number;
};

export type TalentoResumo = { nome: string; area: string | null; servicos: string[]; tags: string | null };

const Oportunidade = z.object({
  empresa: z.string().min(1),
  segmento: z.string(),
  cidade: z.string(),
  contexto: z.string().min(1),
  por_que_sancho: z.string(),
  talentos_sugeridos: z.array(z.string()),
  servico_sugerido: z.string(),
  decisor_cargo: z.string(),
  decisor_nome: z.string(),
  decisor_perfil_url: z.string(),
  contato_publico: z.string(),
  abordagem: z.string(),
  fontes: z.array(z.string()).min(1),
});
export type Oportunidade = z.infer<typeof Oportunidade>;
const Resultado = z.object({ oportunidades: z.array(Oportunidade) });

const MODELO = "claude-opus-5-6";

const FERRAMENTA_REGISTRO: Anthropic.Beta.BetaTool = {
  name: "registrar_oportunidades",
  description:
    "Registra as oportunidades de prospecção encontradas na pesquisa. Chame uma única vez, ao final, com todas as oportunidades verificadas.",
  strict: true,
  input_schema: {
    type: "object",
    additionalProperties: false,
    required: ["oportunidades"],
    properties: {
      oportunidades: {
        type: "array",
        items: {
          type: "object",
          additionalProperties: false,
          required: [
            "empresa", "segmento", "cidade", "contexto", "por_que_sancho", "talentos_sugeridos", "servico_sugerido",
            "decisor_cargo", "decisor_nome", "decisor_perfil_url", "contato_publico", "abordagem", "fontes",
          ],
          properties: {
            empresa: { type: "string", description: "Nome da empresa ou instituição" },
            segmento: { type: "string" },
            cidade: { type: "string" },
            contexto: { type: "string", description: "Gatilho atual que justifica o contato (evento anunciado, expansão, data comemorativa, campanha), com data quando houver" },
            por_que_sancho: { type: "string", description: "Por que o cast da Sancho resolve essa necessidade, em 1-2 frases" },
            talentos_sugeridos: { type: "array", items: { type: "string" }, description: "Nomes exatamente como na lista do cast" },
            servico_sugerido: { type: "string", description: "Palestra, mestre de cerimônias, show musical, intervenção artística, publicidade…" },
            decisor_cargo: { type: "string", description: "Cargo de quem decide (ex.: Gerente de RH, Head de Marketing, Coordenador de Eventos)" },
            decisor_nome: { type: "string", description: "Nome só se publicado em fonte pública profissional; senão, string vazia" },
            decisor_perfil_url: { type: "string", description: "URL do perfil profissional público (ex.: LinkedIn) se encontrado; senão, string vazia" },
            contato_publico: { type: "string", description: "Canal corporativo público encontrado (site, página de contato, e-mail ou telefone institucional); senão, string vazia" },
            abordagem: { type: "string", description: "Mensagem curta de primeiro contato (WhatsApp/e-mail), tom cordial e comercial, citando o contexto" },
            fontes: { type: "array", items: { type: "string" }, description: "URLs consultadas que comprovam o contexto e os contatos" },
          },
        },
      },
    },
  },
};

function sistema(talentos: TalentoResumo[], clientesAtuais: string[]) {
  const cast = talentos
    .map((t) => `- ${t.nome}: ${t.area ?? ""} | serviços: ${t.servicos.join(", ") || "—"}${t.tags ? ` | ${t.tags}` : ""}`)
    .join("\n");
  return `Você é o agente de inteligência de mercado da Sancho Gestão de Carreiras, agência de talentos de Fortaleza (CE) que vende para empresas: palestrantes, mestres de cerimônias e apresentadores, shows musicais, intervenções artísticas e publicidade com criadores de conteúdo.

Sua tarefa: pesquisar na internet empresas e instituições com uma necessidade atual que o cast da Sancho resolve, para a consultora fazer prospecção ativa.

Como trabalhar:
1. Pesquise com a busca na internet: notícias recentes, eventos corporativos anunciados (convenções, kick-offs, SIPAT, aniversários de empresa, feiras, congressos), expansões, inaugurações, campanhas de marca e calendários de eventos da região pedida.
2. Para cada empresa, procure quem decide a contratação (RH, marketing, comunicação, eventos, compras) e os canais corporativos públicos.
3. Escolha do cast abaixo os talentos que encaixam, usando os nomes exatamente como estão.
4. Ao final, chame a ferramenta registrar_oportunidades uma única vez com as oportunidades.

Regras (obrigatórias):
- Use só informação encontrada nas fontes. Nunca invente nomes, e-mails, telefones ou eventos. Quando não achar, deixe o campo como string vazia.
- Dados de pessoas: só nome, cargo e perfil profissional publicados em fonte pública (site da empresa, imprensa, LinkedIn). Não colete e-mail ou telefone pessoal; contato só institucional (LGPD).
- Toda oportunidade precisa de ao menos uma fonte (URL) que comprove o contexto.
- Não sugira empresas que já são clientes da Sancho (lista abaixo).
- Prefira oportunidades com prazo próximo (próximos 1 a 6 meses) e na região pedida.
- Escreva em português do Brasil.

Cast da Sancho:
${cast}

Clientes atuais (não sugerir):
${clientesAtuais.slice(0, 400).join("; ") || "—"}`;
}

function pedido(f: FiltrosBusca) {
  return `Encontre ${f.quantidade ?? 6} oportunidades de prospecção ativa.
- Serviço em foco: ${f.servico || "qualquer serviço do cast"}
- Segmento: ${f.segmento || "qualquer segmento"}
- Região: ${f.regiao || "Fortaleza e Ceará"}
- Ocasião / momento: ${f.ocasiao || "qualquer evento corporativo nos próximos meses"}
${f.talento ? `- Priorize oportunidades para o talento: ${f.talento}` : ""}`;
}

export class ErroInteligencia extends Error {}

export async function buscarOportunidades(f: FiltrosBusca, talentos: TalentoResumo[], clientesAtuais: string[]): Promise<Oportunidade[]> {
  if (!process.env.ANTHROPIC_API_KEY) throw new ErroInteligencia("A chave da API do Claude (ANTHROPIC_API_KEY) ainda não está configurada no servidor.");
  const client = new Anthropic();
  const messages: Anthropic.Beta.BetaMessageParam[] = [{ role: "user", content: pedido(f) }];

  for (let rodada = 0; rodada < 8; rodada++) {
    let resp: Anthropic.Beta.BetaMessage;
    try {
      resp = await client.beta.messages.create({
        model: MODELO,
        max_tokens: 16000,
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        output_config: { effort: "medium" },
        system: sistema(talentos, clientesAtuais),
        tools: [
          { type: "web_search_20260318", name: "web_search", max_uses: 10,
            user_location: { type: "approximate", country: "BR", region: "Ceará", city: "Fortaleza", timezone: "America/Fortaleza" } },
          FERRAMENTA_REGISTRO,
        ],
        tool_choice: { type: "auto" },
        messages,
      });
    } catch (e) {
      if (e instanceof Anthropic.AuthenticationError) throw new ErroInteligencia("A chave da API do Claude é inválida.");
      if (e instanceof Anthropic.RateLimitError) throw new ErroInteligencia("Muitas buscas ao mesmo tempo. Tente de novo em 1 minuto.");
      if (e instanceof Anthropic.APIError) throw new ErroInteligencia(`A pesquisa falhou (${e.status}). Tente de novo.`);
      throw e;
    }

    if (resp.stop_reason === "refusal") throw new ErroInteligencia("A pesquisa foi recusada. Ajuste os filtros e tente de novo.");
    if (resp.stop_reason === "pause_turn") {
      messages.push({ role: "assistant", content: resp.content });
      continue;
    }
    if (resp.stop_reason === "tool_use") {
      const chamada = resp.content.find(
        (b): b is Anthropic.Beta.BetaToolUseBlock => b.type === "tool_use" && b.name === "registrar_oportunidades",
      );
      if (chamada) {
        const r = Resultado.safeParse(chamada.input);
        if (!r.success) throw new ErroInteligencia("O resultado da pesquisa veio incompleto. Tente de novo.");
        const nomes = new Set(talentos.map((t) => t.nome));
        return r.data.oportunidades.map((o) => ({ ...o, talentos_sugeridos: o.talentos_sugeridos.filter((n) => nomes.has(n)) }));
      }
    }
    // terminou sem registrar: pede o registro
    messages.push({ role: "assistant", content: resp.content });
    messages.push({ role: "user", content: "Agora chame registrar_oportunidades com as oportunidades que você verificou." });
  }
  throw new ErroInteligencia("A pesquisa demorou demais. Tente com filtros mais específicos.");
}
