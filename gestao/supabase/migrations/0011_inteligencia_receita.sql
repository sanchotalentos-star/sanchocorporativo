-- Fase 1 dos agentes: Pipeline, relatório do CEO e painel "Sancho Inteligência de Receita".
-- * Verticais: Sancho Talentos, Sancho Experiências & Eventos, Sancho Conexões (regra configurável).
-- * Recebimentos: marcados no app (o RD não guarda pagamentos).
-- * inteligencia_receita(): responde as 7 perguntas do painel, para o time todo ou para um agente.

-- ---------- Verticais ----------
insert into configuracoes (chave, valor) values ('verticais', '{
  "nomes": {"talentos": "Sancho Talentos", "experiencias": "Sancho Experiências & Eventos", "conexoes": "Sancho Conexões"},
  "por_etapa": {"Combo de Eventos": "experiencias", "Arquitetura de Relevância": "conexoes"},
  "por_servico": {
    "palestra": "talentos", "treinamento": "talentos", "mestre_cerimonias": "talentos", "stand_up": "talentos",
    "publicidade": "talentos", "insert_youtube": "talentos", "rede_social": "talentos", "stories": "talentos",
    "pocket_show": "experiencias", "producao_evento": "experiencias", "outro": "conexoes"
  },
  "padrao": "talentos"
}') on conflict (chave) do nothing;

-- Etapa vence serviço (ex.: um MC vendido dentro de um Combo de Eventos é da vertical Experiências).
create or replace function vertical_de(p_servico tipo_servico, p_etapa_rd_id text) returns text
language sql stable security invoker set search_path = public as $$
  with c as (select valor from configuracoes where chave = 'verticais')
  select coalesce(
    (select c.valor->'por_etapa'->>e.nome from c, funil_etapas e where e.rd_id = p_etapa_rd_id),
    (select c.valor->'por_servico'->>p_servico::text from c),
    (select c.valor->>'padrao' from c),
    'talentos');
$$;

-- ---------- Recebimentos ----------
create table recebimentos (
  id uuid primary key default gen_random_uuid(),
  oportunidade_id uuid not null references oportunidades(id) on delete cascade,
  valor numeric(14,2) not null check (valor > 0),
  recebido_em date not null default current_date,
  observacao text,
  registrado_por uuid references agentes(id),
  criado_em timestamptz not null default now()
);
create index on recebimentos (oportunidade_id);
create index on recebimentos (recebido_em);
alter table recebimentos enable row level security;
create policy leitura_time on recebimentos for select to authenticated using (agente_atual() is not null);
create policy time_escreve on recebimentos for all to authenticated using (agente_atual() is not null) with check (agente_atual() is not null);

-- Contratos fechados antes desta data contam como já recebidos (o controle começa aqui).
insert into configuracoes (chave, valor) values ('recebimentos_controle_desde', '"2026-12-01"') on conflict (chave) do nothing;
-- Previsão sem data no RD: prazo estimado pela etapa (dias).
insert into configuracoes (chave, valor) values ('prazo_estimado_por_etapa', '{
  "Negociação": 30, "Combo de Eventos": 60, "Prospect": 90, "Arquitetura de Relevância": 90
}') on conflict (chave) do nothing;
-- Proposta sem retorno: dias parada numa etapa de proposta.
insert into configuracoes (chave, valor) values ('dias_proposta_sem_retorno', '5') on conflict (chave) do nothing;
-- Metas mensais por vertical (editáveis no painel): {"2027-01": {"talentos": 0, ...}}
insert into configuracoes (chave, valor) values ('metas_vertical', '{}') on conflict (chave) do nothing;

-- ---------- Inteligência de Receita ----------
create or replace function inteligencia_receita(p_inicio date, p_fim date, p_agente uuid default null)
returns jsonb language plpgsql stable security invoker set search_path = public as $$
declare
  v_parada int := coalesce((select (valor #>> '{}')::int from configuracoes where chave = 'dias_oportunidade_parada'), 7);
  v_sem_retorno int := coalesce((select (valor #>> '{}')::int from configuracoes where chave = 'dias_proposta_sem_retorno'), 5);
  v_controle date := coalesce((select (valor #>> '{}')::date from configuracoes where chave = 'recebimentos_controle_desde'), date '2026-12-01');
  v_prazos jsonb := coalesce((select valor from configuracoes where chave = 'prazo_estimado_por_etapa'), '{}');
  r jsonb;
begin
  with ops as (
    select o.*, e.nome etapa, coalesce(e.probabilidade, 0) / 100.0 prob, e.fase_cascata fase,
           vertical_de(o.servico, o.etapa_rd_id) vertical, c.nome cliente, a.nome agente
    from oportunidades o
    left join funil_etapas e on e.rd_id = o.etapa_rd_id
    left join clientes c on c.id = o.cliente_id
    left join agentes a on a.id = o.agente_id
    where p_agente is null or o.agente_id = p_agente
  ),
  ganhas as (select * from ops where status = 'ganha' and fechada_em >= p_inicio and fechada_em < p_fim + 1),
  perdidas as (select * from ops where status = 'perdida' and fechada_em >= p_inicio and fechada_em < p_fim + 1),
  abertas as (
    select ops.*,
      -- data provável: previsão do RD; sem ela, estimativa pela etapa
      coalesce(previsao_fechamento, current_date + coalesce((v_prazos->>etapa)::int, 90)) data_prov,
      previsao_fechamento is null previsao_estimada
    from ops where status = 'aberta'
  ),
  rec as (
    select r.oportunidade_id, sum(r.valor) recebido from recebimentos r group by 1
  ),
  rec_periodo as (
    select o.vertical, sum(r.valor) v from recebimentos r join ops o on o.id = r.oportunidade_id
    where r.recebido_em >= p_inicio and r.recebido_em <= p_fim group by 1
  ),
  a_receber as (
    select o.id, o.rd_id, o.nome, o.cliente, o.agente, o.vertical, o.valor, o.fechada_em,
           o.valor - coalesce(rec.recebido, 0) saldo
    from ops o left join rec on rec.oportunidade_id = o.id
    where o.status = 'ganha' and o.fechada_em >= v_controle and o.valor - coalesce(rec.recebido, 0) > 0
  ),
  riscos as (
    select a.id, a.rd_id, a.nome, a.cliente, a.agente, a.vertical, a.valor, a.etapa, a.prob,
      case
        when a.previsao_fechamento is not null and a.previsao_fechamento < current_date then 'previsao_vencida'
        when a.fase = 'proposta' and a.etapa_desde < now() - make_interval(days => v_sem_retorno) then 'proposta_sem_retorno'
        when a.etapa_desde < now() - make_interval(days => v_parada) and a.valor > 0 then 'parada'
        when a.valor = 0 and a.fase = 'proposta' then 'sem_valor'
      end motivo,
      floor(extract(epoch from now() - a.etapa_desde) / 86400)::int dias_na_etapa
    from abertas a
  )
  select jsonb_build_object(
    'periodo', jsonb_build_object('inicio', p_inicio, 'fim', p_fim),
    'vendido', jsonb_build_object(
      'total', coalesce((select sum(valor) from ganhas), 0),
      'qtd', (select count(*) from ganhas),
      'por_vertical', coalesce((select jsonb_object_agg(vertical, v) from (select vertical, sum(valor) v from ganhas group by 1) x), '{}')),
    'recebido', jsonb_build_object(
      'total', coalesce((select sum(v) from rec_periodo), 0),
      'por_vertical', coalesce((select jsonb_object_agg(vertical, v) from rec_periodo), '{}')),
    'a_receber', jsonb_build_object(
      'total', coalesce((select sum(saldo) from a_receber), 0),
      'qtd', (select count(*) from a_receber),
      'desde', v_controle,
      'itens', coalesce((select jsonb_agg(to_jsonb(x) order by x.fechada_em) from (select * from a_receber order by fechada_em limit 50) x), '[]')),
    'aberto', jsonb_build_object(
      'total', coalesce((select sum(valor) from abertas), 0),
      'ponderado', coalesce((select round(sum(valor * prob), 2) from abertas), 0),
      'qtd', (select count(*) from abertas),
      'sem_valor', (select count(*) from abertas where valor = 0),
      'por_vertical', coalesce((select jsonb_object_agg(vertical, jsonb_build_object('total', t, 'ponderado', p))
                               from (select vertical, sum(valor) t, round(sum(valor * prob), 2) p from abertas group by 1) x), '{}')),
    'previsao', jsonb_build_object(
      'd30', coalesce((select round(sum(valor * prob), 2) from abertas where data_prov <= current_date + 30), 0),
      'd60', coalesce((select round(sum(valor * prob), 2) from abertas where data_prov <= current_date + 60), 0),
      'd90', coalesce((select round(sum(valor * prob), 2) from abertas where data_prov <= current_date + 90), 0),
      'com_data_rd', (select count(*) from abertas where not previsao_estimada and valor > 0),
      'estimadas', (select count(*) from abertas where previsao_estimada and valor > 0)),
    'escapando', jsonb_build_object(
      'paradas', jsonb_build_object('qtd', (select count(*) from riscos where motivo = 'parada'), 'valor', coalesce((select sum(valor) from riscos where motivo = 'parada'), 0)),
      'proposta_sem_retorno', jsonb_build_object('qtd', (select count(*) from riscos where motivo = 'proposta_sem_retorno'), 'valor', coalesce((select sum(valor) from riscos where motivo = 'proposta_sem_retorno'), 0)),
      'previsao_vencida', jsonb_build_object('qtd', (select count(*) from riscos where motivo = 'previsao_vencida'), 'valor', coalesce((select sum(valor) from riscos where motivo = 'previsao_vencida'), 0)),
      'sem_valor', (select count(*) from riscos where motivo = 'sem_valor'),
      'perdidas', jsonb_build_object('qtd', (select count(*) from perdidas), 'valor', coalesce((select sum(valor) from perdidas), 0),
        'motivos', coalesce((select jsonb_object_agg(m, n) from (select coalesce(motivo_perda, 'Sem motivo') m, count(*) n from perdidas group by 1) x), '{}'))),
    'acoes', coalesce((select jsonb_agg(to_jsonb(x)) from (
        select id, rd_id, nome, cliente, agente, vertical, valor, etapa, motivo, dias_na_etapa
        from riscos where motivo is not null
        order by (valor * greatest(prob, 0.1)) desc, dias_na_etapa desc limit 12) x), '[]')
  ) into r;
  return r;
end $$;
