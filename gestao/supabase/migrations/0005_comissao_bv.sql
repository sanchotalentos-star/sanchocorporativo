-- Regras de comissão definidas pela gestão (03/12/2026):
-- * ativo      → venda ativa, 10% da margem
-- * indicacao  → venda ativa (BV — Bonificação por Venda), 10% da margem
-- * inbound    → venda passiva (o cliente nos procurou), 5% da margem
-- * indefinida → pendente de classificação (ex.: fonte "Cliente Ativo" sem dizer quem buscou o negócio)
drop view if exists vw_comissoes;
create view vw_comissoes with (security_invoker = true) as
select o.id as oportunidade_id, o.agente_id, o.valor, o.origem, o.fechada_em,
       case o.origem when 'ativo' then 'ativa' when 'indicacao' then 'ativa (BV)'
                     when 'inbound' then 'passiva' else 'pendente' end as tipo_venda,
       round(o.valor * 0.20, 2) as margem_sancho,
       case when o.origem in ('ativo', 'indicacao') then round(o.valor * 0.20 * 0.10, 2)
            when o.origem = 'inbound' then round(o.valor * 0.20 * 0.05, 2)
       end as comissao
from oportunidades o where o.status = 'ganha';
