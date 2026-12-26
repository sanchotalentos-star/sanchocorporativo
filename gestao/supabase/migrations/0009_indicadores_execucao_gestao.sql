-- Indicadores de execução (entregas dos agenciados), prospecção ativa e gestão do time.
-- * Novos tipos de atividade para o lançamento rápido (o que o RD não registra).
-- * atividades.no_prazo: a entrega aconteceu na data combinada?
-- * metricas.direcao (quanto menor, melhor) e metricas.acumula (soma no período x taxa/foto do momento).
-- * Indicadores de gestão são do time inteiro e aparecem para o gestor.

-- ---------- Atividades ----------
alter table atividades drop constraint atividades_tipo_check;
alter table atividades add constraint atividades_tipo_check check (tipo in (
  -- relacionamento e funil
  'ligacao','ligacao_efetiva','whatsapp','email','followup',
  'reuniao_agendada','reuniao_realizada','briefing',
  'indicacao_solicitada','indicacao_recebida','cliente_reativado',
  -- prospecção ativa
  'empresa_mapeada','decisor_identificado','portfolio_enviado','data_reservada','evento_networking',
  -- execução / entregas dos agenciados
  'roteiro_enviado','gravacao_realizada','entrega_realizada','conteudo_publicado','pos_venda'
));
alter table atividades add column if not exists no_prazo boolean;

-- ---------- Métricas ----------
alter table metricas drop constraint metricas_grupo_check;
alter table metricas add constraint metricas_grupo_check
  check (grupo in ('atividade','prospeccao','avanco','proposta','fechamento','relacionamento','execucao','gestao'));
alter table metricas add column if not exists direcao direcao_kpi not null default 'maior_melhor';
alter table metricas add column if not exists acumula boolean not null default true;
update metricas set acumula = false where codigo = 'ticket_medio';

insert into metricas (codigo, nome, grupo, unidade, ordem, direcao, acumula) values
  -- prospecção ativa
  ('empresas_mapeadas',      'Empresas mapeadas (contas-alvo)',           'prospeccao', 'quantidade',  5, 'maior_melhor', true),
  ('decisores_identificados','Decisores identificados (RH, marketing, eventos)', 'prospeccao', 'quantidade',  6, 'maior_melhor', true),
  ('portfolios_enviados',    'Apresentações do cast enviadas',            'prospeccao', 'quantidade',  7, 'maior_melhor', true),
  ('datas_reservadas',       'Datas pré-reservadas na agenda do talento', 'prospeccao', 'quantidade',  8, 'maior_melhor', true),
  ('eventos_networking',     'Eventos e feiras de networking',            'prospeccao', 'quantidade',  9, 'maior_melhor', true),
  ('cross_selling',          'Vendas com mais de um talento/serviço',     'fechamento', 'quantidade', 43, 'maior_melhor', true),
  ('conversao_propostas',    'Taxa de conversão: ganhas ÷ encerradas (%)', 'fechamento', 'percentual', 44, 'maior_melhor', false),
  -- execução / entregas
  ('roteiros_enviados',      'Roteiros e briefings enviados ao talento',  'execucao',   'quantidade', 60, 'maior_melhor', true),
  ('gravacoes_realizadas',   'Gravações realizadas',                      'execucao',   'quantidade', 61, 'maior_melhor', true),
  ('entregas_realizadas',    'Entregas realizadas (eventos e serviços)',  'execucao',   'quantidade', 62, 'maior_melhor', true),
  ('entregas_no_prazo',      'Entregas no prazo (%)',                     'execucao',   'percentual', 63, 'maior_melhor', false),
  ('conteudos_publicados',   'Conteúdos aprovados e publicados',          'execucao',   'quantidade', 64, 'maior_melhor', true),
  ('pos_vendas',             'Pós-venda feito (depoimento, fotos, NPS)',  'execucao',   'quantidade', 65, 'maior_melhor', true),
  -- gestão (time inteiro)
  ('faturamento_time',       'Faturamento do time',                       'gestao',     'moeda',      80, 'maior_melhor', true),
  ('conversao_time',         'Conversão do time: ganhas ÷ encerradas (%)','gestao',     'percentual', 81, 'maior_melhor', false),
  ('ciclo_medio',            'Ciclo médio de venda (dias)',               'gestao',     'quantidade', 82, 'menor_melhor', false),
  ('crm_completo',           'Negociações com dados completos no RD (%)', 'gestao',     'percentual', 83, 'maior_melhor', false),
  ('perdas_sem_motivo',      'Perdas sem motivo claro',                   'gestao',     'quantidade', 84, 'menor_melhor', true),
  ('negociacoes_paradas',    'Negociações paradas há mais de 7 dias',     'gestao',     'quantidade', 85, 'menor_melhor', false),
  ('entregas_no_prazo_time', 'Entregas no prazo do time (%)',             'gestao',     'percentual', 86, 'maior_melhor', false),
  ('atividades_time',        'Atividades registradas pelo time',          'gestao',     'quantidade', 87, 'maior_melhor', true)
on conflict (codigo) do update set nome = excluded.nome, grupo = excluded.grupo, unidade = excluded.unidade,
  ordem = excluded.ordem, direcao = excluded.direcao, acumula = excluded.acumula;

-- ---------- Realizado (substitui a versão de 0003) ----------
create or replace function realizado(p_inicio date, p_fim date)
returns table (agente_id uuid, metrica text, valor numeric)
language sql stable security invoker set search_path = public as $$
  with ativ as (
    select a.agente_id, a.tipo, count(*)::numeric n,
           count(*) filter (where a.no_prazo is true)::numeric n_prazo,
           count(*) filter (where a.no_prazo is not null)::numeric n_avaliadas
    from atividades a
    where a.ocorrida_em >= p_inicio and a.ocorrida_em < p_fim + 1
    group by 1, 2
  ),
  props as (
    select o.agente_id, count(distinct o.id)::numeric n, coalesce(sum(o.valor),0) v
    from oportunidade_etapas_hist h
    join oportunidades o on o.id = h.oportunidade_id
    join funil_etapas e on e.rd_id = h.etapa_rd_id and e.fase_cascata = 'proposta'
    where h.entrou_em >= p_inicio and h.entrou_em < p_fim + 1
      and not exists (
        select 1 from oportunidade_etapas_hist h2
        join funil_etapas e2 on e2.rd_id = h2.etapa_rd_id and e2.fase_cascata = 'proposta'
        where h2.oportunidade_id = h.oportunidade_id and h2.entrou_em < h.entrou_em)
    group by 1
  ),
  ganhos as (
    select o.agente_id, count(*)::numeric n, coalesce(sum(o.valor),0) v,
           count(*) filter (where cardinality(o.talentos_ids) > 1 or jsonb_array_length(coalesce(o.produtos, '[]'::jsonb)) > 1)::numeric cross_n
    from oportunidades o
    where o.status = 'ganha' and o.fechada_em >= p_inicio and o.fechada_em < p_fim + 1
    group by 1
  ),
  encerradas as (
    select o.agente_id, count(*) filter (where o.status = 'ganha')::numeric ganhas, count(*)::numeric total
    from oportunidades o
    where o.status in ('ganha','perdida') and o.fechada_em >= p_inicio and o.fechada_em < p_fim + 1
    group by 1
  ),
  por_agente as (
    select agente_id, 'ligacoes' metrica, sum(n) valor from ativ where tipo in ('ligacao','ligacao_efetiva') group by 1
    union all select agente_id, 'ligacoes_efetivas', n from ativ where tipo = 'ligacao_efetiva'
    union all select agente_id, 'whatsapp', n from ativ where tipo = 'whatsapp'
    union all select agente_id, 'emails', n from ativ where tipo = 'email'
    union all select agente_id, 'followups', n from ativ where tipo = 'followup'
    union all select agente_id, 'reunioes_agendadas', n from ativ where tipo = 'reuniao_agendada'
    union all select agente_id, 'reunioes_realizadas', n from ativ where tipo = 'reuniao_realizada'
    union all select agente_id, 'briefings', n from ativ where tipo = 'briefing'
    union all select agente_id, 'indicacoes_solicitadas', n from ativ where tipo = 'indicacao_solicitada'
    union all select agente_id, 'indicacoes_recebidas', n from ativ where tipo = 'indicacao_recebida'
    union all select agente_id, 'clientes_reativados', n from ativ where tipo = 'cliente_reativado'
    union all select agente_id, 'empresas_mapeadas', n from ativ where tipo = 'empresa_mapeada'
    union all select agente_id, 'decisores_identificados', n from ativ where tipo = 'decisor_identificado'
    union all select agente_id, 'portfolios_enviados', n from ativ where tipo = 'portfolio_enviado'
    union all select agente_id, 'datas_reservadas', n from ativ where tipo = 'data_reservada'
    union all select agente_id, 'eventos_networking', n from ativ where tipo = 'evento_networking'
    union all select agente_id, 'roteiros_enviados', n from ativ where tipo = 'roteiro_enviado'
    union all select agente_id, 'gravacoes_realizadas', n from ativ where tipo = 'gravacao_realizada'
    union all select agente_id, 'entregas_realizadas', n from ativ where tipo = 'entrega_realizada'
    union all select agente_id, 'entregas_no_prazo', round(n_prazo / n_avaliadas * 100, 1) from ativ where tipo = 'entrega_realizada' and n_avaliadas > 0
    union all select agente_id, 'conteudos_publicados', n from ativ where tipo = 'conteudo_publicado'
    union all select agente_id, 'pos_vendas', n from ativ where tipo = 'pos_venda'
    union all select agente_id, 'propostas', n from props
    union all select agente_id, 'valor_proposto', v from props
    union all select agente_id, 'contratos', n from ganhos
    union all select agente_id, 'faturamento', v from ganhos
    union all select agente_id, 'ticket_medio', round(v / nullif(n,0), 2) from ganhos
    union all select agente_id, 'cross_selling', cross_n from ganhos
    union all select agente_id, 'conversao_propostas', round(ganhas / total * 100, 1) from encerradas where total > 0
  ),
  -- ---------- Gestão: números do time, atribuídos a quem é gestor ----------
  time_ as (
    select
      (select coalesce(sum(v),0) from ganhos) faturamento,
      (select round(sum(ganhas) / nullif(sum(total),0) * 100, 1) from encerradas) conversao,
      (select round(avg(extract(epoch from (o.fechada_em - o.criada_rd_em)) / 86400), 1)
         from oportunidades o where o.status = 'ganha' and o.fechada_em >= p_inicio and o.fechada_em < p_fim + 1 and o.criada_rd_em is not null) ciclo,
      (select round(100.0 * count(*) filter (where o.origem <> 'indefinida' and o.valor > 0 and jsonb_array_length(coalesce(o.produtos,'[]'::jsonb)) > 0) / nullif(count(*),0), 1)
         from oportunidades o where o.status = 'aberta' or (o.fechada_em >= p_inicio and o.fechada_em < p_fim + 1)) crm,
      (select count(*) from oportunidades o where o.status = 'perdida' and o.fechada_em >= p_inicio and o.fechada_em < p_fim + 1
         and (o.motivo_perda is null or lower(o.motivo_perda) in ('outros', 'outro'))) perdas_sem_motivo,
      (select count(*) from oportunidades o where o.status = 'aberta'
         and o.etapa_desde < now() - make_interval(days => coalesce((select (valor #>> '{}')::int from configuracoes where chave = 'dias_oportunidade_parada'), 7)))  paradas,
      (select round(sum(n_prazo) / nullif(sum(n_avaliadas),0) * 100, 1) from ativ where tipo = 'entrega_realizada') entregas_prazo,
      (select coalesce(sum(n),0) from ativ) atividades
  ),
  gestao as (
    select g.id agente_id, x.metrica, x.valor
    from agentes g
    cross join time_ t
    cross join lateral (values
      ('faturamento_time', t.faturamento),
      ('conversao_time', t.conversao),
      ('ciclo_medio', t.ciclo),
      ('crm_completo', t.crm),
      ('perdas_sem_motivo', t.perdas_sem_motivo::numeric),
      ('negociacoes_paradas', t.paradas::numeric),
      ('entregas_no_prazo_time', t.entregas_prazo),
      ('atividades_time', t.atividades)
    ) x(metrica, valor)
    where g.papel = 'gestor' and g.ativo and x.valor is not null
  )
  select agente_id, metrica, valor from por_agente
  union all select agente_id, metrica, valor from gestao;
$$;

-- ---------- Indicadores de cada papel ----------
update configuracoes set valor = '{
  "Wladson": {
    "semana": ["reunioes_realizadas", "propostas", "negociacoes_paradas", "atividades_time"],
    "mes": ["faturamento_time", "faturamento", "contratos", "valor_proposto", "conversao_time", "ciclo_medio",
            "crm_completo", "perdas_sem_motivo", "entregas_no_prazo_time", "indicacoes_recebidas"]
  },
  "Jéssica": {
    "semana": ["followups", "briefings", "propostas", "roteiros_enviados", "gravacoes_realizadas", "entregas_realizadas"],
    "mes": ["faturamento", "contratos", "ticket_medio", "conversao_propostas", "entregas_no_prazo",
            "conteudos_publicados", "pos_vendas", "clientes_reativados"]
  },
  "Raquel": {
    "semana": ["empresas_mapeadas", "decisores_identificados", "ligacoes", "ligacoes_efetivas", "portfolios_enviados",
               "reunioes_agendadas", "reunioes_realizadas", "propostas", "datas_reservadas"],
    "mes": ["faturamento", "contratos", "valor_proposto", "conversao_propostas", "cross_selling",
            "eventos_networking", "indicacoes_solicitadas", "entregas_realizadas", "pos_vendas"]
  }
}'::jsonb where chave = 'metricas_por_agente';
