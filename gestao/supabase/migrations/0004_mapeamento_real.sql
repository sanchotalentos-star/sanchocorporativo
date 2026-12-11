-- Ajustes após a inspeção da conta RD Station da Sancho (dez/2026):
-- * O RD tem UM usuário compartilhado; o agente responsável vem do campo personalizado
--   de negociação "Agente" (opção). → agentes.rd_nome_agente
-- * "Agenciado" é texto livre, pode ter vários nomes e apelidos. → talentos.apelidos,
--   oportunidades.agenciado_texto, oportunidades.talentos_ids
-- * O dono do cliente é quem iniciou a tratativa (1ª negociação da empresa), salvo
--   definição manual da gestão. → clientes.dono_manual + recalcular_donos_clientes()
-- * Tarefas pendentes do RD servem de agenda de follow-up. → rd_tarefas já guarda pendentes.

alter table agentes add column rd_nome_agente text unique;
alter table talentos add column apelidos text[] not null default '{}';
alter table oportunidades add column agenciado_texto text;
alter table oportunidades add column talentos_ids uuid[] not null default '{}';
alter table oportunidades add column produtos jsonb;
alter table clientes add column dono_manual boolean not null default false;
alter table rd_tarefas add column cliente_id uuid references clientes(id) on delete set null;

alter type tipo_servico add value if not exists 'producao_evento';
alter type tipo_servico add value if not exists 'outro';

create index on oportunidades (cliente_id, criada_rd_em);
create index on rd_tarefas (agente_id, concluida, vence_em);

-- Dono do cliente = agente da negociação mais antiga daquela empresa ("quem iniciou a tratativa"),
-- exceto quando a gestão definiu manualmente.
create or replace function recalcular_donos_clientes() returns int
language sql security definer set search_path = public as $$
  with primeiro as (
    select distinct on (o.cliente_id) o.cliente_id, o.agente_id
    from oportunidades o
    where o.cliente_id is not null and o.agente_id is not null
    order by o.cliente_id, o.criada_rd_em nulls last, o.id
  ), upd as (
    update clientes c set dono_agente_id = p.agente_id
    from primeiro p
    where c.id = p.cliente_id and not c.dono_manual and c.dono_agente_id is distinct from p.agente_id
    returning 1
  )
  select count(*)::int from upd;
$$;
revoke all on function recalcular_donos_clientes() from public, anon, authenticated;
