-- Histórico de etapas (preenchido pela sincronização quando a etapa muda).
-- Permite contar "propostas enviadas" no período e medir tempo parado.
create table oportunidade_etapas_hist (
  id bigserial primary key,
  oportunidade_id uuid not null references oportunidades(id) on delete cascade,
  etapa_rd_id text references funil_etapas(rd_id),
  entrou_em timestamptz not null default now()
);
create index on oportunidade_etapas_hist (entrou_em);
alter table oportunidade_etapas_hist enable row level security;
create policy leitura_time on oportunidade_etapas_hist for select to authenticated using (agente_atual() is not null);
create policy gestor_tudo on oportunidade_etapas_hist for all to authenticated using (eh_gestor()) with check (eh_gestor());

-- Realizado por agente e métrica no intervalo [p_inicio, p_fim] (datas inclusivas).
-- Atividades: manuais + tarefas concluídas do RD (sincronizadas em `atividades` com fonte='rd').
create or replace function realizado(p_inicio date, p_fim date)
returns table (agente_id uuid, metrica text, valor numeric)
language sql stable security invoker set search_path = public as $$
  with ativ as (
    select a.agente_id, a.tipo, count(*)::numeric n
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
      and not exists (  -- conta só a primeira entrada em fase de proposta
        select 1 from oportunidade_etapas_hist h2
        join funil_etapas e2 on e2.rd_id = h2.etapa_rd_id and e2.fase_cascata = 'proposta'
        where h2.oportunidade_id = h.oportunidade_id and h2.entrou_em < h.entrou_em)
    group by 1
  ),
  ganhos as (
    select o.agente_id, count(*)::numeric n, coalesce(sum(o.valor),0) v
    from oportunidades o
    where o.status = 'ganha' and o.fechada_em >= p_inicio and o.fechada_em < p_fim + 1
    group by 1
  )
  select agente_id, 'ligacoes', sum(n) from ativ where tipo in ('ligacao','ligacao_efetiva') group by 1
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
  union all select agente_id, 'propostas', n from props
  union all select agente_id, 'valor_proposto', v from props
  union all select agente_id, 'contratos', n from ganhos
  union all select agente_id, 'faturamento', v from ganhos
  union all select agente_id, 'ticket_medio', round(v / nullif(n,0), 2) from ganhos;
$$;

-- Streak: dias úteis consecutivos (até hoje) com ao menos uma atividade registrada.
create or replace function streak_atividades(p_agente uuid)
returns int language plpgsql stable security invoker set search_path = public as $$
declare d date := current_date; n int := 0;
begin
  -- hoje ainda em andamento não quebra a sequência
  if not exists (select 1 from atividades where agente_id = p_agente and ocorrida_em::date = d) then
    d := d - 1;
  end if;
  loop
    if extract(isodow from d) >= 6 then d := d - 1; continue; end if;
    exit when not exists (select 1 from atividades where agente_id = p_agente and ocorrida_em::date = d);
    n := n + 1; d := d - 1;
    exit when n > 365;
  end loop;
  return n;
end $$;
