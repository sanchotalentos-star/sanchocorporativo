/**
 * Cliente mínimo da API v1 do RD Station CRM (somente leitura).
 * Docs: https://developers.rdstation.com/reference/crm-v1-introducao-e-requisitos
 * - Autenticação: query param `token` (o token do usuário define a visibilidade).
 * - Limite: 120 req/min; listas retornam no máximo 10.000 registros por consulta.
 */
const BASE = process.env.RD_STATION_BASE_URL ?? "https://crm.rdstation.com/api/v1";

export class ErroRD extends Error {
  constructor(public status: number, public caminho: string, corpo: string) {
    super(`RD ${status} em ${caminho}: ${corpo.slice(0, 200)}`);
  }
}

function token(): string {
  const t = process.env.RD_STATION_TOKEN;
  if (!t) throw new Error("RD_STATION_TOKEN não definido (variável de ambiente).");
  return t;
}

const espera = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function rdGet<T = unknown>(caminho: string, params: Record<string, string | number> = {}): Promise<T> {
  const url = new URL(BASE + caminho);
  url.searchParams.set("token", token());
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, String(v));
  for (let tentativa = 0; tentativa < 5; tentativa++) {
    const r = await fetch(url, { headers: { accept: "application/json" }, cache: "no-store" });
    if (r.status === 429 || r.status >= 500) {
      const retry = Number(r.headers.get("retry-after")) || 2 ** tentativa;
      await espera(retry * 1000);
      continue;
    }
    if (!r.ok) throw new ErroRD(r.status, caminho, await r.text());
    return (await r.json()) as T;
  }
  throw new ErroRD(429, caminho, "limite de tentativas excedido");
}

/**
 * Percorre todas as páginas de uma lista. As listas v1 retornam
 * `{ <chave>: [...], has_more, total }` (algumas retornam o array direto).
 */
export async function rdListarTudo<T = Record<string, unknown>>(
  caminho: string,
  chave: string,
  params: Record<string, string | number> = {},
  maxPaginas = 50,
): Promise<T[]> {
  const todos: T[] = [];
  for (let page = 1; page <= maxPaginas; page++) {
    const resp = await rdGet<Record<string, unknown> | T[]>(caminho, { ...params, page, limit: 200 });
    const itens = (Array.isArray(resp) ? resp : (resp[chave] as T[])) ?? [];
    todos.push(...itens);
    const temMais = !Array.isArray(resp) && resp.has_more === true;
    if (!temMais || itens.length === 0) break;
    await espera(550); // < 120 req/min
  }
  return todos;
}
