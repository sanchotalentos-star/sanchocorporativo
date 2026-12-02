-- =====================================================================
-- Sancho Corporativo — Schema base (Fase 0)
-- RD Station CRM é a fonte de verdade de clientes, negociações, etapas
-- e donos. Tabelas "rd_*"/espelho são escritas SOMENTE pela sincronização.
-- O sistema acrescenta: metas, atividades manuais, ritos, engajamento,
-- curadoria, onboarding e KPIs mensais da Sancho.
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------- Tipos ----------
create type papel_agente as enum ('gestor', 'consultor', 'leitura');
create type origem_venda as enum ('ativo', 'inbound', 'indicacao', 'indefinida');
create type status_oportunidade as enum ('aberta', 'ganha', 'perdida');
create type tipo_servico as enum (
  'palestra', 'mestre_cerimonias', 'treinamento', 'pocket_show', 'stand_up',
  'publicidade', 'insert_youtube', 'rede_social', 'stories'
);
create type linha_produto as enum ('palestra', 'apresentacao', 'publicidade', 'intervencao_artistica');
create type periodo_tipo as enum ('semana', 'mes');
create type nivel_meta as enum ('base', 'desafio', 'superacao');
create type fonte_registro as enum ('manual', 'rd');
create type status_compromisso as enum ('pendente', 'feito', 'nao_feito');
create type tipo_rito as enum ('semanal', 'quinzenal', 'diario');
create type direcao_kpi as enum ('maior_melhor', 'menor_melhor');
create type unidade_kpi as enum ('moeda', 'percentual', 'quantidade', 'nota', 'outro');
create type farol as enum ('vermelho', 'amarelo', 'verde', 'vinho', 'sem_meta');

-- ---------- Agentes (usuários) ----------
create table agentes (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid unique references auth.users(id) on delete set null,
  nome text not null,
  email text unique,
  papel papel_agente not null default 'consultor',
  rd_user_id text unique,              -- id do usuário no RD Station CRM
  foco text,                           -- ex.: "publicidade + inbound", "palestrantes (ativo)"
  ativo boolean not null default true,
  saiu_em date,
  criado_em timestamptz not null default now()
);

-- ---------- Talentos (agenciados) — base: Cast_Sancho_SERVIÇOS.xlsx ----------
create table talentos (
  id uuid primary key default gen_random_uuid(),
  nome text not null unique,
  area_principal text,
  especialidades text,
  publico_ideal text,
  tom text,
  custo_beneficio text,                -- "Alto" | "Muito Alto"
  onde_funciona text,
  onde_evitar text,
  proposta_valor text,
  tags text,
  resumo text,
  resumo_conteudo text,
  classe_margem text check (classe_margem in ('alta','media','baixa')), -- definida pela gestão (Curador)
  rd_valor_campo text,                 -- como o nome aparece no campo "agenciado" do RD
  ativo boolean not null default true,
  atualizado_em timestamptz not null default now()
);

create table talento_servicos (
  talento_id uuid not null references talentos(id) on delete cascade,
  servico tipo_servico not null,
  cache_referencia numeric(12,2) not null,
  primary key (talento_id, servico)
);

create table talento_bloqueios (
  id uuid primary key default gen_random_uuid(),
  talento_id uuid not null references talentos(id) on delete cascade,
  inicio date not null,
  fim date not null,
  motivo text
);

-- ---------- Espelho do RD Station CRM (somente sincronização escreve) ----------
create table rd_usuarios (
  rd_id text primary key,
  nome text, email text, ativo boolean,
  sincronizado_em timestamptz not null default now()
);

create table funis (
  rd_id text primary key,
  nome text not null,
  sincronizado_em timestamptz not null default now()
);

create table funil_etapas (
  rd_id text primary key,
  funil_rd_id text references funis(rd_id) on delete cascade,
  nome text not null,
  ordem int,
  probabilidade numeric(5,2),          -- % configurada AQUI para pipeline ponderado
  fase_cascata text check (fase_cascata in ('avanco','proposta','fechamento')),
  sincronizado_em timestamptz not null default now()
);

create table clientes (
  id uuid primary key default gen_random_uuid(),
  rd_id text unique not null,
  nome text not null,
  segmento text,
  dono_agente_id uuid references agentes(id),   -- derivado do dono no RD
  rd_dono_id text,
  criado_rd_em timestamptz,
  raw jsonb,
  sincronizado_em timestamptz not null default now()
);

create table contatos (
  id uuid primary key default gen_random_uuid(),
  rd_id text unique not null,
  cliente_id uuid references clientes(id) on delete set null,
  nome text, cargo text, email text, telefone text,
  raw jsonb,
  sincronizado_em timestamptz not null default now()
);

create table oportunidades (
  id uuid primary key default gen_random_uuid(),
  rd_id text unique not null,
  nome text not null,
  cliente_id uuid references clientes(id) on delete set null,
  agente_id uuid references agentes(id),
  rd_dono_id text,
  etapa_rd_id text references funil_etapas(rd_id),
  etapa_desde timestamptz,             -- para o alerta "parada há X dias"
  valor numeric(14,2) not null default 0,
  status status_oportunidade not null default 'aberta',
  motivo_perda text,
  origem origem_venda not null default 'indefinida',
  origem_rd text,                      -- valor bruto da fonte no RD
  talento_id uuid references talentos(id),
  servico tipo_servico,
  linha linha_produto,
  data_evento date,
  previsao_fechamento date,
  fechada_em timestamptz,
  criada_rd_em timestamptz,
  atualizada_rd_em timestamptz,
  campos_personalizados jsonb,
  raw jsonb,
  sincronizado_em timestamptz not null default now()
);
create index on oportunidades (agente_id, status);
create index on oportunidades (fechada_em);

create table rd_tarefas (
  rd_id text primary key,
  oportunidade_id uuid references oportunidades(id) on delete cascade,
  agente_id uuid references agentes(id),
  tipo text,                           -- call, email, meeting, whatsapp, task, visit, lunch
  assunto text,
  vence_em timestamptz,
  concluida boolean,
  concluida_em timestamptz,
  raw jsonb,
  sincronizado_em timestamptz not null default now()
);

create table sync_execucoes (
  id bigserial primary key,
  iniciada_em timestamptz not null default now(),
  finalizada_em timestamptz,
  disparo text not null default 'agendado',     -- agendado | manual
  contagens jsonb,
  erro text
);

-- ---------- Atividades (só o que o RD não registra) ----------
create table atividades (
  id uuid primary key default gen_random_uuid(),
  agente_id uuid not null references agentes(id),
  tipo text not null check (tipo in (
    'ligacao','ligacao_efetiva','whatsapp','email','followup',
    'reuniao_agendada','reuniao_realizada','briefing',
    'indicacao_solicitada','indicacao_recebida','cliente_reativado'
  )),
  cliente_id uuid references clientes(id),
  oportunidade_id uuid references oportunidades(id),
  talento_id uuid references talentos(id),
  resultado text,
  proximo_passo text,
  proximo_passo_em date,
  ocorrida_em timestamptz not null default now(),
  fonte fonte_registro not null default 'manual',
  rd_tarefa_id text unique references rd_tarefas(rd_id),
  criada_em timestamptz not null default now()
);
create index on atividades (agente_id, ocorrida_em);

-- ---------- Metas em cascata e engajamento ----------
create table metricas (
  codigo text primary key,
  nome text not null,
  grupo text not null check (grupo in ('atividade','avanco','proposta','fechamento','relacionamento')),
  unidade unidade_kpi not null default 'quantidade',
  ordem int not null default 0
);

create table metas (
  id uuid primary key default gen_random_uuid(),
  agente_id uuid references agentes(id),        -- NULL = meta coletiva da Sancho
  metrica text not null references metricas(codigo),
  periodo periodo_tipo not null,
  inicio date not null,                          -- segunda-feira (semana) ou dia 1 (mês)
  valor_base numeric(14,2) not null,
  valor_desafio numeric(14,2),
  valor_superacao numeric(14,2),
  definida_por uuid references agentes(id),
  criada_em timestamptz not null default now(),
  unique nulls not distinct (agente_id, metrica, periodo, inicio)
);

create table reconhecimentos (
  id uuid primary key default gen_random_uuid(),
  nivel text not null check (nivel in ('base','desafio','superacao','coletiva','especial')),
  titulo text not null,
  descricao text,
  ativo boolean not null default true
);

create table conquistas (
  id uuid primary key default gen_random_uuid(),
  agente_id uuid references agentes(id),
  metrica text references metricas(codigo),
  periodo periodo_tipo,
  inicio date,
  nivel nivel_meta,
  valor numeric(14,2),
  recorde_pessoal boolean not null default false,
  celebrada boolean not null default false,
  criada_em timestamptz not null default now(),
  unique nulls not distinct (agente_id, metrica, periodo, inicio, nivel)
);

-- ---------- Fila de entrada de leads ----------
create table leads_entrada (
  id uuid primary key default gen_random_uuid(),
  recebido_em timestamptz not null default now(),
  canal text,                          -- whatsapp, instagram, site, email, agenciado, indicacao
  nome_contato text,
  empresa text,
  talento_interesse_id uuid references talentos(id),
  descricao text,
  cliente_id uuid references clientes(id),
  agente_sugerido_id uuid references agentes(id),
  regra text,                          -- dono_rd | foco | manual
  agente_destino_id uuid references agentes(id),
  distribuido_por uuid references agentes(id),
  distribuido_em timestamptz,
  atendido_em timestamptz,
  oportunidade_rd_id text,
  status text not null default 'novo' check (status in ('novo','distribuido','atendido','descartado'))
);

-- ---------- Ritos de gestão ----------
create table reunioes (
  id uuid primary key default gen_random_uuid(),
  tipo tipo_rito not null,
  data date not null,
  conduzida_por uuid references agentes(id),
  pauta jsonb,                         -- snapshot congelado da pauta automática
  ata text,
  encerrada boolean not null default false,
  criada_em timestamptz not null default now()
);

create table compromissos (
  id uuid primary key default gen_random_uuid(),
  reuniao_id uuid not null references reunioes(id) on delete cascade,
  agente_id uuid references agentes(id),
  descricao text not null,
  prazo date,
  status status_compromisso not null default 'pendente',
  motivo text,
  checado_em_reuniao_id uuid references reunioes(id)
);

create table planos_acao (
  id uuid primary key default gen_random_uuid(),
  reuniao_id uuid references reunioes(id) on delete set null,
  tema text,
  acao text not null,
  responsavel_id uuid references agentes(id),
  prazo date,
  status text not null default 'aberto' check (status in ('aberto','em_andamento','concluido','cancelado')),
  concluido_em timestamptz
);

create table prioridades_dia (
  id uuid primary key default gen_random_uuid(),
  agente_id uuid not null references agentes(id),
  data date not null,
  ordem smallint not null check (ordem between 1 and 3),
  texto text not null,
  oportunidade_id uuid references oportunidades(id),
  feita boolean not null default false,
  unique (agente_id, data, ordem)
);

create table notificacoes (
  id uuid primary key default gen_random_uuid(),
  agente_id uuid references agentes(id),
  tipo text not null,
  titulo text not null,
  link text,
  enviar_em timestamptz not null default now(),
  lida_em timestamptz,
  enviada_email_em timestamptz
);

-- ---------- Curador Sancho Corporativo ----------
create table curadoria_sessoes (
  id uuid primary key default gen_random_uuid(),
  agente_id uuid references agentes(id),
  respostas jsonb not null,            -- 8 perguntas do modo SDR
  aplicar_bv boolean not null default false,
  ranking jsonb,
  oportunidade_id uuid references oportunidades(id),
  criada_em timestamptz not null default now()
);

-- ---------- Onboarding ----------
create table onboarding_etapas (
  id uuid primary key default gen_random_uuid(),
  ordem int not null,
  titulo text not null,
  conteudo text                         -- markdown editável pelo gestor
);
create table onboarding_itens (
  id uuid primary key default gen_random_uuid(),
  etapa_id uuid not null references onboarding_etapas(id) on delete cascade,
  ordem int not null,
  descricao text not null
);
create table onboarding_progresso (
  agente_id uuid not null references agentes(id) on delete cascade,
  item_id uuid not null references onboarding_itens(id) on delete cascade,
  concluido_em timestamptz not null default now(),
  primary key (agente_id, item_id)
);

-- ---------- KPIs mensais da Sancho (antigo prompt do HUB, agora só Sancho) ----------
create table kpi_definicoes (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  descricao text,
  formula text,
  area text not null check (area in ('Financeiro','Comercial','Marketing','Governança','Operações','Pessoas')),
  direcao direcao_kpi not null default 'maior_melhor',
  unidade unidade_kpi not null default 'quantidade',
  responsavel_id uuid references agentes(id),
  ativo boolean not null default true,
  excluido_em timestamptz,
  criado_em timestamptz not null default now()
);
create table kpi_valores (
  id uuid primary key default gen_random_uuid(),
  kpi_id uuid not null references kpi_definicoes(id),
  competencia char(7) not null check (competencia ~ '^\d{4}-\d{2}$'),
  realizado numeric(14,2),
  meta numeric(14,2),
  observacao text,
  rascunho boolean not null default true,
  versao int not null default 1,
  atualizado_por uuid references agentes(id),
  atualizado_em timestamptz not null default now(),
  unique (kpi_id, competencia)
);
create table competencias (
  competencia char(7) primary key,
  estado text not null default 'aberto' check (estado in ('aberto','submetido','validado'))
);

-- ---------- Configurações e auditoria ----------
create table configuracoes (
  chave text primary key,
  valor jsonb not null
);

create table audit_log (
  id bigserial primary key,
  entidade text not null,
  entidade_id text,
  acao text not null,
  diff jsonb,
  usuario_id uuid,
  criado_em timestamptz not null default now()
);

-- =====================================================================
-- Funções de apoio
-- =====================================================================

-- Farol único da Sancho: vermelho ≤40 | amarelo 41–84 | verde 85–100 | vinho >100
create or replace function calcular_farol(atingimento numeric)
returns farol language sql immutable as $$
  select case
    when atingimento is null then 'sem_meta'::farol
    when atingimento > 100 then 'vinho'
    when atingimento >= 85 then 'verde'
    when atingimento > 40 then 'amarelo'
    else 'vermelho'
  end;
$$;

-- Atingimento com direção invertível (KPIs "quanto menor, melhor")
create or replace function calcular_atingimento(realizado numeric, meta numeric, dir direcao_kpi)
returns numeric language sql immutable as $$
  select case
    when meta is null or meta = 0 then null
    when dir = 'maior_melhor' then round(coalesce(realizado,0) / meta * 100, 2)
    when realizado is null or realizado = 0 then 100
    else round(meta / realizado * 100, 2)
  end;
$$;

create or replace function agente_atual() returns uuid
language sql stable security definer set search_path = public as $$
  select id from agentes where auth_user_id = auth.uid() and ativo
$$;

create or replace function eh_gestor() returns boolean
language sql stable security definer set search_path = public as $$
  select exists(select 1 from agentes where auth_user_id = auth.uid() and ativo and papel = 'gestor')
$$;

-- Comissão (Manual de Comissionamento v1.0): margem 20%; ativa 10%, passiva 5% da margem.
create or replace view vw_comissoes with (security_invoker = true) as
select o.id as oportunidade_id, o.agente_id, o.valor, o.origem, o.fechada_em,
       round(o.valor * 0.20, 2) as margem_sancho,
       round(o.valor * 0.20 * case when o.origem = 'ativo' then 0.10 else 0.05 end, 2) as comissao
from oportunidades o where o.status = 'ganha';

-- =====================================================================
-- RLS: gestor vê/edita tudo; consultor vê o time (gestão à vista)
-- e edita apenas o que é seu. Espelho RD: só leitura no app.
-- =====================================================================
do $$
declare t text;
begin
  foreach t in array array[
    'agentes','talentos','talento_servicos','talento_bloqueios','rd_usuarios','funis','funil_etapas',
    'clientes','contatos','oportunidades','rd_tarefas','sync_execucoes','atividades','metricas','metas',
    'reconhecimentos','conquistas','leads_entrada','reunioes','compromissos','planos_acao','prioridades_dia',
    'notificacoes','curadoria_sessoes','onboarding_etapas','onboarding_itens','onboarding_progresso',
    'kpi_definicoes','kpi_valores','competencias','configuracoes','audit_log'
  ] loop
    execute format('alter table %I enable row level security', t);
    execute format('create policy leitura_time on %I for select to authenticated using (agente_atual() is not null)', t);
    execute format('create policy gestor_tudo on %I for all to authenticated using (eh_gestor()) with check (eh_gestor())', t);
  end loop;
end $$;

-- Consultor escreve no que é dele
create policy proprio_insert on atividades for insert to authenticated with check (agente_id = agente_atual());
create policy proprio_update on atividades for update to authenticated using (agente_id = agente_atual());
create policy proprio_delete on atividades for delete to authenticated using (agente_id = agente_atual());
create policy proprio_all on prioridades_dia for all to authenticated using (agente_id = agente_atual()) with check (agente_id = agente_atual());
create policy proprio_all on onboarding_progresso for all to authenticated using (agente_id = agente_atual()) with check (agente_id = agente_atual());
create policy proprio_insert on curadoria_sessoes for insert to authenticated with check (agente_id = agente_atual());
create policy proprio_update on compromissos for update to authenticated using (agente_id = agente_atual());
create policy proprio_update on leads_entrada for update to authenticated using (agente_destino_id = agente_atual());
create policy proprio_update on notificacoes for update to authenticated using (agente_id = agente_atual());
create policy proprio_update on kpi_valores for update to authenticated
  using (exists (select 1 from kpi_definicoes k where k.id = kpi_id and k.responsavel_id = agente_atual()));
