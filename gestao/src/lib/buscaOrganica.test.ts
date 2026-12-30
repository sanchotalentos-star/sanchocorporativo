import { test } from "node:test";
import assert from "node:assert/strict";
import { cargoDecisor, lerRss, linksDecisor, mensagemAbordagem, montarConsultas } from "./buscaOrganica";

const XML = `<?xml version="1.0"?><rss><channel>
<item><title>Convenção de vendas da Dália apresenta catálogo em vídeo - Live Marketing News</title>
<link>https://news.google.com/rss/articles/abc</link><pubDate>Sat, 26 Dec 2026 10:00:00 GMT</pubDate>
<source url="https://livemarketing.com.br">Live Marketing News</source></item>
<item><title>Empresa &amp; Cia inaugura nova unidade em Fortaleza - O Povo</title>
<link>https://news.google.com/rss/articles/def</link><pubDate>Thu, 24 Dec 2026 08:00:00 GMT</pubDate>
<source url="https://www.opovo.com.br">O Povo</source></item>
</channel></rss>`;

test("lê o RSS do Google Notícias e limpa o título", () => {
  const n = lerRss(XML, "teste");
  assert.equal(n.length, 2);
  assert.equal(n[0].titulo, "Convenção de vendas da Dália apresenta catálogo em vídeo");
  assert.equal(n[0].fonte, "Live Marketing News");
  assert.equal(n[1].titulo, "Empresa & Cia inaugura nova unidade em Fortaleza");
  assert.equal(n[1].data, "2026-12-24T08:00:00.000Z");
});

test("monta consultas a partir dos filtros", () => {
  const q = montarConsultas({ servico: "Palestra", segmento: "Indústria", regiao: "Fortaleza", ocasiao: "SIPAT" });
  assert.equal(q.length, 4);
  assert.ok(q[0].startsWith('"SIPAT" Fortaleza'));
  assert.ok(q.every((c) => c.endsWith("when:120d")));
  assert.equal(montarConsultas({ servico: "", segmento: "", regiao: "", ocasiao: "" }).length, 2);
});

test("decisor, links e mensagem", () => {
  assert.equal(cargoDecisor("Publicidade com criadores"), "Marketing / Comunicação");
  assert.equal(cargoDecisor("Show musical"), "Eventos / Endomarketing / RH");
  assert.equal(cargoDecisor("Palestra"), "RH / Treinamento e Desenvolvimento");
  const l = linksDecisor("Dália", "Marketing / Comunicação");
  assert.ok(l.linkedin.startsWith("https://www.google.com/search?q=site%3Alinkedin.com%2Fin"));
  const m = mensagemAbordagem({ consultora: "Raquel Silva", empresa: "Dália", gatilho: "Convenção de vendas da Dália", talento: "Wladson Sidney", servico: "Mestre de cerimônias" });
  assert.ok(m.includes("Aqui é Raquel"));
  assert.ok(m.includes("temos Wladson Sidney (mestre de cerimônias), que ajuda a deixar"));
  assert.ok(mensagemAbordagem({ consultora: "Ana", empresa: "X", gatilho: "Y" }).includes("temos talentos no nosso cast que ajudam a deixar"));
});

test("filtra manchetes que falam de evento", async () => {
  const { ehNoticiaDeEvento } = await import("./buscaOrganica");
  assert.equal(ehNoticiaDeEvento("Circuito cearense de feiras agropecuárias inclui Sobral em 2027"), true);
  assert.equal(ehNoticiaDeEvento("Fortaleza recebe congresso nacional de cardiologia"), true);
  assert.equal(ehNoticiaDeEvento("Relatório Focus prevê alta de 0,6% do PIB em 2027"), false);
});
