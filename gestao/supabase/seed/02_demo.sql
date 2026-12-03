-- DADOS FICTÍCIOS para testes locais. NÃO aplicar em produção.
-- Agentes, clientes e negociações inventados; talentos vêm de 01_talentos_privado.sql
-- (se ausente, cria 3 talentos de exemplo).
select setseed(0.42);

insert into talentos (nome, area_principal, tom, custo_beneficio)
select * from (values ('Talento Demo Palestra','Liderança','Inspirador','Alto'),
                      ('Talento Demo MC','Eventos','Formal','Alto'),
                      ('Talento Demo Publi','Influência','Divertido','Muito Alto')) v
where not exists (select 1 from talentos);
insert into talento_servicos (talento_id, servico, cache_referencia)
select id, case area_principal when 'Eventos' then 'mestre_cerimonias' when 'Influência' then 'publicidade' else 'palestra' end::tipo_servico, 8000
from talentos where nome like 'Talento Demo%' on conflict do nothing;

insert into agentes (nome, email, papel, rd_user_id, foco) values
  ('Gestor Demo',      'gestor@demo.sancho',     'gestor',    'rd-u-gestor', 'Gestão e apresentações'),
  ('Consultora Ana',   'ana@demo.sancho',        'consultor', 'rd-u-ana',    'Publicidade e inbound'),
  ('Consultora Bia',   'bia@demo.sancho',        'consultor', 'rd-u-bia',    'Palestrantes (venda ativa)')
on conflict (email) do nothing;

insert into funis (rd_id, nome) values ('rd-p-1', 'Funil Comercial') on conflict do nothing;
insert into funil_etapas (rd_id, funil_rd_id, nome, ordem, probabilidade, fase_cascata) values
  ('rd-s-1','rd-p-1','Novo contato',        1, 10, null),
  ('rd-s-2','rd-p-1','Reunião / briefing',  2, 25, 'avanco'),
  ('rd-s-3','rd-p-1','Proposta enviada',    3, 50, 'proposta'),
  ('rd-s-4','rd-p-1','Negociação',          4, 75, 'proposta'),
  ('rd-s-5','rd-p-1','Fechado',             5, 100,'fechamento')
on conflict (rd_id) do nothing;

-- 24 clientes fictícios, donos distribuídos
insert into clientes (rd_id, nome, segmento, dono_agente_id, rd_dono_id)
select 'rd-o-'||g,
       (array['Construtora','Indústria','Rede de Farmácias','Universidade','Banco','Cooperativa','Shopping','Hospital'])[1+(g%8)]
         || ' ' || (array['Aurora','Jangada','Mandacaru','Litoral','Sertão','Farol'])[1+(g%6)] || ' (demo)',
       (array['Indústria','Varejo','Educação','Saúde','Serviços'])[1+(g%5)],
       a.id, a.rd_user_id
from generate_series(1,24) g
join lateral (select id, rd_user_id from agentes where email like '%@demo.sancho' order by email offset (g%3) limit 1) a on true
on conflict (rd_id) do nothing;

-- 60 oportunidades nos últimos 90 dias
insert into oportunidades (rd_id, nome, cliente_id, agente_id, rd_dono_id, etapa_rd_id, etapa_desde, valor, status,
  motivo_perda, origem, talento_id, servico, linha, data_evento, previsao_fechamento, fechada_em, criada_rd_em)
select 'rd-d-'||g,
       s.servico_nome || ' — ' || c.nome,
       c.id, c.dono_agente_id, c.rd_dono_id,
       case st when 'ganha' then 'rd-s-5' when 'perdida' then 'rd-s-3' else 'rd-s-'||(1+(g%4)) end,
       now() - ((g%15) || ' days')::interval,
       s.cache_referencia * (1 + (g%3)*0.1),
       st::status_oportunidade,
       case when st='perdida' then (array['Preço','Data indisponível','Escolheu outro fornecedor','Evento cancelado'])[1+(g%4)] end,
       (array['ativo','inbound','indicacao','inbound'])[1+(g%4)]::origem_venda,
       s.talento_id, s.servico,
       case when s.servico in ('palestra','treinamento') then 'palestra'
            when s.servico in ('mestre_cerimonias') then 'apresentacao'
            when s.servico in ('publicidade','insert_youtube','rede_social','stories') then 'publicidade'
            else 'intervencao_artistica' end::linha_produto,
       current_date + (10 + g%60),
       current_date + (g%20),
       case when st in ('ganha','perdida') then now() - ((g%40) || ' days')::interval end,
       now() - ((g%90) || ' days')::interval
from generate_series(1,60) g
cross join lateral (select case when g%5=0 then 'ganha' when g%7=0 then 'perdida' else 'aberta' end as st) x
join lateral (select * from clientes where rd_id = 'rd-o-'||(1+(g%24))) c on true
join lateral (select ts.talento_id, ts.servico, ts.cache_referencia,
                     initcap(replace(ts.servico::text,'_',' ')) as servico_nome
              from talento_servicos ts order by md5(g::text || ts.talento_id::text || ts.servico::text) limit 1) s on true
on conflict (rd_id) do nothing;

-- Atividades manuais dos últimos 21 dias
insert into atividades (agente_id, tipo, cliente_id, ocorrida_em, resultado, proximo_passo, proximo_passo_em)
select a.id,
       (array['ligacao','ligacao','ligacao','ligacao_efetiva','whatsapp','whatsapp','email','followup','reuniao_agendada','indicacao_solicitada'])[1+floor(random()*10)::int],
       (select id from clientes order by random() limit 1),
       date_trunc('day', now()) - (d || ' days')::interval + (9 + floor(random()*9)::int || ' hours')::interval,
       null,
       case when random() < 0.3 then 'Retornar com proposta' end,
       case when random() < 0.3 then current_date + (floor(random()*6)::int - 2) end
from agentes a
cross join generate_series(0,20) d
cross join generate_series(1,6) n
where a.email like '%@demo.sancho'
  and extract(isodow from current_date - d) < 6
  and random() < case a.papel when 'gestor' then 0.25 else 0.75 end;

-- Metas da semana e do mês corrente (base / desafio / superação)
insert into metas (agente_id, metrica, periodo, inicio, valor_base, valor_desafio, valor_superacao)
select a.id, m.metrica, m.periodo::periodo_tipo,
       case m.periodo when 'semana' then date_trunc('week', current_date)::date else date_trunc('month', current_date)::date end,
       m.base, m.desafio, m.superacao
from agentes a
cross join (values
  ('ligacoes','semana',60,80,100), ('ligacoes_efetivas','semana',15,20,25), ('whatsapp','semana',40,55,70),
  ('reunioes_agendadas','semana',4,6,8), ('propostas','semana',3,4,6),
  ('faturamento','mes',40000,55000,70000), ('contratos','mes',5,7,9)
) m(metrica, periodo, base, desafio, superacao)
where a.email like '%@demo.sancho' and a.papel = 'consultor'
on conflict do nothing;

insert into metas (agente_id, metrica, periodo, inicio, valor_base, valor_desafio, valor_superacao)
values (null, 'faturamento', 'mes', date_trunc('month', current_date)::date, 120000, 150000, 180000)
on conflict do nothing;

-- Histórico de etapas fictício: quem está em proposta/negociação/fechado passou por "Proposta enviada"
insert into oportunidade_etapas_hist (oportunidade_id, etapa_rd_id, entrou_em)
select o.id, 'rd-s-3', coalesce(o.fechada_em, o.etapa_desde) - interval '3 days'
from oportunidades o
where o.rd_id like 'rd-d-%' and (o.etapa_rd_id in ('rd-s-3','rd-s-4','rd-s-5') or o.status <> 'aberta');
