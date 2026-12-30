/**
 * Busca gratuita e orgânica de oportunidades: Google Notícias (RSS público, sem chave).
 * Procura gatilhos de venda — convenções, eventos, inaugurações, expansões, aniversários,
 * campanhas — no segmento e na região escolhidos. Sem IA: a consultora decide o que vale.
 */

export type FiltrosOrganicos = { servico: string; segmento: string; regiao: string; ocasiao: string };
export type Noticia = { titulo: string; fonte: string; link: string; data: string | null; busca: string };

const GATILHOS_EVENTO = ['convenção', 'congresso', 'encontro', '"evento corporativo"', '"kick-off"', 'premiação'];
const GATILHOS_EMPRESA = ['inaugura', 'expansão', '"nova unidade"', 'aniversário', 'investimento', 'lançamento'];

const entidades: Record<string, string> = { "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&#39;": "'", "&apos;": "'", "&nbsp;": " " };
const decodificar = (s: string) =>
  s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&[a-z#0-9]+;/gi, (e) => entidades[e] ?? e)
    .trim();

/** Monta as consultas a partir dos filtros (2 a 4 buscas, últimos ~4 meses). */
export function montarConsultas(f: FiltrosOrganicos): string[] {
  const regiao = f.regiao.trim() || "Ceará";
  const seg = f.segmento.trim();
  const q: string[] = [];
  if (f.ocasiao.trim()) q.push(`"${f.ocasiao.trim()}" ${regiao}`);
  q.push(`${seg ? seg + " " : ""}${regiao} ${GATILHOS_EVENTO.join(" OR ")}`);
  q.push(`${seg ? seg + " " : ""}${regiao} ${GATILHOS_EMPRESA.join(" OR ")}`);
  if (f.servico.trim()) q.push(`"${f.servico.trim()}" ${seg} ${regiao}`.replace(/\s+/g, " "));
  return q.map((c) => `${c} when:120d`);
}

/** Lê o RSS do Google Notícias. Títulos vêm como "Título - Fonte". */
export function lerRss(xml: string, busca: string): Noticia[] {
  const itens = xml.match(/<item>[\s\S]*?<\/item>/g) ?? [];
  return itens.map((it) => {
    const tag = (t: string) => decodificar(it.match(new RegExp(`<${t}[^>]*>([\\s\\S]*?)</${t}>`))?.[1] ?? "");
    const fonte = tag("source");
    let titulo = tag("title");
    if (fonte && titulo.endsWith(` - ${fonte}`)) titulo = titulo.slice(0, -(fonte.length + 3));
    const pub = tag("pubDate");
    const d = pub ? new Date(pub) : null;
    return { titulo, fonte, link: tag("link"), data: d && !isNaN(d.getTime()) ? d.toISOString() : null, busca };
  }).filter((n) => n.titulo && n.link);
}

const chave = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim().slice(0, 80);

export async function buscarNoticias(f: FiltrosOrganicos, limite = 30): Promise<Noticia[]> {
  return buscarConsultas(montarConsultas(f), limite);
}

/** Consultas para eventos anunciados (a realizar) numa região: congressos, feiras, convenções, encontros. */
export function consultasEventos(regiao: string, ano: number): string[] {
  const r = regiao.trim() || "Brasil";
  return [
    `congresso ${ano} ${r}`,
    `feira ${ano} ${r} (empresas OR negócios OR setor)`,
    `(convenção OR "encontro nacional" OR "encontro regional") ${ano} ${r}`,
    `(fórum OR summit OR seminário OR simpósio OR expo) ${ano} ${r}`,
  ].map((c) => `${c} when:90d`);
}

const PALAVRAS_EVENTO = /\b(congresso|feira|conven[çc][ãa]o|encontro|summit|f[óo]rum|expo\w*|semana|festival|semin[áa]rio|simp[óo]sio|confer[êe]ncia|premia[çc][ãa]o|circuito|jornada|show|evento)/i;
/** Mantém só manchetes que falam de um evento. */
export const ehNoticiaDeEvento = (titulo: string) => PALAVRAS_EVENTO.test(titulo);

export async function buscarConsultas(consultas: string[], limite = 30): Promise<Noticia[]> {
  const resultados = await Promise.all(consultas.map(async (q) => {
    const url = `https://news.google.com/rss/search?q=${encodeURIComponent(q)}&hl=pt-BR&gl=BR&ceid=BR:pt-419`;
    try {
      const r = await fetch(url, { headers: { "user-agent": "Mozilla/5.0 (compatible; SanchoCorporativo/1.0)" }, cache: "no-store", signal: AbortSignal.timeout(10000) });
      return r.ok ? lerRss(await r.text(), q.replace(/ when:\d+d$/, "")) : [];
    } catch {
      return [];
    }
  }));
  const vistos = new Set<string>();
  return resultados.flat()
    .filter((n) => { const k = chave(n.titulo); if (vistos.has(k)) return false; vistos.add(k); return true; })
    .sort((a, b) => (b.data ?? "").localeCompare(a.data ?? ""))
    .slice(0, limite);
}

/** Cargo de quem costuma decidir, pelo tipo de serviço. */
export function cargoDecisor(servico: string): string {
  const s = servico.toLowerCase();
  if (/publi|criador|influenc|marca/.test(s)) return "Marketing / Comunicação";
  if (/show|interven|cerim|apresent|festa/.test(s)) return "Eventos / Endomarketing / RH";
  return "RH / Treinamento e Desenvolvimento";
}

/** Mensagem de primeiro contato a partir de um modelo (sem IA). */
export function mensagemAbordagem(p: { consultora: string; empresa: string; gatilho: string; talento?: string; servico?: string }) {
  const oferta = p.talento
    ? `${p.talento}${p.servico ? ` (${p.servico.toLowerCase()})` : ""}, que ajuda`
    : p.servico ? `opções de ${p.servico.toLowerCase()} no nosso cast, que ajudam` : "talentos no nosso cast que ajudam";
  return `Olá! Tudo bem? Aqui é ${p.consultora.split(" ")[0]}, da Sancho Gestão de Carreiras, agência de talentos de Fortaleza.

Vi a notícia "${p.gatilho}" e lembrei da ${p.empresa}. Para momentos assim, temos ${oferta} a deixar o evento marcante para o time e os convidados.

Posso te enviar a apresentação do nosso cast com as opções e valores?`;
}

/** Links gratuitos para achar o decisor e o contato institucional. */
export function linksDecisor(empresa: string, cargo: string) {
  const g = (q: string) => `https://www.google.com/search?q=${encodeURIComponent(q)}`;
  const cargos = cargo.split("/").map((c) => `"${c.trim()}"`).join(" OR ");
  return {
    linkedin: g(`site:linkedin.com/in (${cargos}) "${empresa}"`),
    contato: g(`"${empresa}" contato eventos OR "fale conosco"`),
  };
}
