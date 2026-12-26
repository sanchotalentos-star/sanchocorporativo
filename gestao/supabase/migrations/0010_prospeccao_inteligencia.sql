-- Agente de Inteligência de Mercado: oportunidades de prospecção ativa sugeridas por pesquisa na internet.
-- Cada consultora vê as próprias sugestões; o gestor vê todas.
-- Somente dados profissionais públicos (empresa, cargo, canais corporativos), sempre com a fonte (LGPD).
create table prospeccoes_sugeridas (
  id uuid primary key default gen_random_uuid(),
  agente_id uuid not null references agentes(id),
  criada_em timestamptz not null default now(),
  busca jsonb not null,                    -- filtros usados (foco, segmento, região, ocasião, talento)
  empresa text not null,
  segmento text,
  cidade text,
  contexto text not null,                  -- gatilho do momento: notícia, evento anunciado, expansão…
  por_que_sancho text,                     -- por que o cast encaixa
  talentos_sugeridos text[] not null default '{}',
  servico_sugerido text,
  decisor_cargo text,
  decisor_nome text,
  decisor_perfil_url text,                 -- perfil profissional público (ex.: LinkedIn)
  contato_publico text,                    -- canal corporativo público (site, e-mail/telefone institucional)
  abordagem text,                          -- mensagem sugerida para o primeiro contato
  fontes text[] not null default '{}',
  status text not null default 'nova' check (status in ('nova','abordando','descartada','virou_negociacao')),
  atualizada_em timestamptz not null default now()
);
create index on prospeccoes_sugeridas (agente_id, status, criada_em desc);

alter table prospeccoes_sugeridas enable row level security;
create policy gestor_tudo on prospeccoes_sugeridas for all to authenticated using (eh_gestor()) with check (eh_gestor());
create policy proprio_select on prospeccoes_sugeridas for select to authenticated using (agente_id = agente_atual());
create policy proprio_insert on prospeccoes_sugeridas for insert to authenticated with check (agente_id = agente_atual());
create policy proprio_update on prospeccoes_sugeridas for update to authenticated using (agente_id = agente_atual());
