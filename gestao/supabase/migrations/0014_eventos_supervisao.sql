-- Supervisão + calendário de eventos para prospecção ativa.

-- ---------- Supervisão ----------
create or replace function eh_supervisao() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from agentes where auth_user_id = auth.uid() and ativo and papel in ('gestor', 'supervisor'));
$$;

-- Supervisão acompanha a prospecção de todo o time (só leitura).
create policy supervisao_select on prospeccoes_sugeridas for select to authenticated using (eh_supervisao());

-- Indicadores do time (gestão) passam a contar também para a supervisão.
do $$
declare d text;
begin
  select pg_get_functiondef('realizado(date,date)'::regprocedure) into d;
  if position('g.papel = ''gestor''' in d) > 0 then
    execute replace(d, 'g.papel = ''gestor''', 'g.papel in (''gestor'', ''supervisor'')');
  end if;
end $$;

update agentes set papel = 'supervisor' where papel = 'consultor' and (nome ilike 'Jéssica%' or nome ilike 'Jessica%');

-- Indicadores de supervisão para a Jéssica (acrescenta só os que faltam).
do $$
declare v jsonb; k text; p text; extra jsonb := '{"semana": ["atividades_time"], "mes": ["entregas_no_prazo_time", "crm_completo"]}';
begin
  select valor into v from configuracoes where chave = 'metricas_por_agente';
  if v is null then return; end if;
  for k in select jsonb_object_keys(v) loop
    continue when k not in ('Jéssica', 'Jessica');
    for p in select jsonb_object_keys(extra) loop
      v := jsonb_set(v, array[k, p], coalesce(v->k->p, '[]') || coalesce((
        select jsonb_agg(m) from jsonb_array_elements(extra->p) m where not coalesce(v->k->p, '[]') @> jsonb_build_array(m)), '[]'));
    end loop;
  end loop;
  update configuracoes set valor = v where chave = 'metricas_por_agente';
end $$;

-- ---------- Calendário de eventos ----------
-- Recorrente: mes_inicio..mes_fim, com dia fixo ou "n-ésimo dia da semana" (ex.: 2º domingo de maio).
-- Agendado: data_inicio/data_fim de uma edição específica.
create table eventos_mercado (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  categoria text not null check (categoria in ('data_profissional','campanha','corporativo','entidade','regional')),
  descricao text,
  publico text,                        -- quem contrata / quem abordar
  servicos text[] not null default '{}',
  recorrente boolean not null default true,
  mes_inicio smallint check (mes_inicio between 1 and 12),
  mes_fim smallint check (mes_fim between 1 and 12),
  dia smallint check (dia between 1 and 31),
  semana_ordinal smallint check (semana_ordinal between 1 and 5),
  dia_semana smallint check (dia_semana between 0 and 6),   -- 0 = domingo
  data_inicio date,
  data_fim date,
  local text,
  uf char(2),
  organizador text,
  antecedencia_dias int not null default 90,
  confirmar_data boolean not null default false,  -- mês típico pelas edições anteriores
  fonte_url text,
  origem text not null default 'manual' check (origem in ('base_historica','noticias','manual')),
  ativo boolean not null default true,
  criado_por uuid references agentes(id),
  criado_em timestamptz not null default now(),
  check (recorrente and mes_inicio is not null or not recorrente and data_inicio is not null)
);
alter table eventos_mercado enable row level security;
create policy leitura_time on eventos_mercado for select to authenticated using (agente_atual() is not null);
create policy time_insert on eventos_mercado for insert to authenticated with check (agente_atual() is not null and origem <> 'base_historica');
create policy gestor_tudo on eventos_mercado for all to authenticated using (eh_gestor()) with check (eh_gestor());

-- O que cada consultora fez com cada edição de um evento.
create table eventos_acompanhamento (
  id uuid primary key default gen_random_uuid(),
  evento_id uuid not null references eventos_mercado(id) on delete cascade,
  agente_id uuid not null references agentes(id),
  edicao date not null,                 -- início da edição trabalhada
  status text not null check (status in ('prospectado','pulado')),
  nota text,
  criado_em timestamptz not null default now(),
  unique (evento_id, agente_id, edicao)
);
alter table eventos_acompanhamento enable row level security;
create policy leitura_time on eventos_acompanhamento for select to authenticated using (agente_atual() is not null);
create policy proprio_all on eventos_acompanhamento for all to authenticated using (agente_id = agente_atual()) with check (agente_id = agente_atual());

-- Quem recebe os eventos como tarefa diária de prospecção.
alter table agentes add column if not exists prospeccao_eventos boolean not null default false;
update agentes set prospeccao_eventos = true where nome ilike 'Raquel%';

-- ---------- Base histórica ----------
insert into eventos_mercado (nome, categoria, descricao, publico, servicos, mes_inicio, mes_fim, dia, semana_ordinal, dia_semana, antecedencia_dias, confirmar_data, local, uf, organizador, origem) values
-- Corporativo recorrente
('Convenções de vendas e kick-off do ano', 'corporativo', 'Empresas abrem o ano com convenção, metas e motivação das equipes.', 'Diretoria comercial, RH e marketing de empresas com equipes de vendas', '{palestra,mestre_cerimonias,pocket_show}', 1, 3, null, null, null, 100, false, null, null, null, 'base_historica'),
('Premiação dos melhores do ano', 'corporativo', 'Cerimônias de reconhecimento de vendedores, franqueados e parceiros.', 'Diretoria comercial e marketing; redes de franquias e revendas', '{mestre_cerimonias,pocket_show,palestra}', 12, 2, null, null, null, 100, false, null, null, null, 'base_historica'),
('Planejamento estratégico anual', 'corporativo', 'Encontros de liderança para fechar o ano e planejar o próximo.', 'CEO, diretoria e RH', '{palestra,treinamento}', 11, 1, null, null, null, 90, false, null, null, null, 'base_historica'),
('Assembleias gerais de cooperativas (AGO)', 'corporativo', 'Cooperativas fazem a AGO nos três primeiros meses do ano (Lei 5.764/71, art. 44), muitas com programação para cooperados.', 'Cooperativas de saúde, crédito e agro (presidência, comunicação, relacionamento com cooperados)', '{palestra,mestre_cerimonias,pocket_show}', 1, 3, null, null, null, 100, false, null, null, null, 'base_historica'),
('SIPAT', 'corporativo', 'Semana Interna de Prevenção de Acidentes, anual e obrigatória pela NR-5; a data é definida pela CIPA de cada empresa.', 'SESMT, CIPA e RH de indústrias, construtoras, hospitais e varejo', '{palestra,stand_up,intervencao}', 1, 12, null, null, null, 60, false, null, null, null, 'base_historica'),
('São João corporativo', 'corporativo', 'Arraiás de empresas e órgãos, muito fortes no Nordeste.', 'RH e endomarketing', '{pocket_show,mestre_cerimonias,intervencao}', 6, 6, null, null, null, 90, false, null, null, null, 'base_historica'),
('Confraternizações de fim de ano', 'corporativo', 'Festas de encerramento do ano para colaboradores e clientes.', 'RH, endomarketing e marketing de relacionamento', '{pocket_show,mestre_cerimonias,stand_up,palestra}', 12, 12, null, null, null, 120, false, null, null, null, 'base_historica'),
('Preparação do varejo para Black Friday e Natal', 'corporativo', 'Treinamentos e encontros de motivação das equipes de loja antes do pico de vendas.', 'Gerência comercial e RH de redes varejistas e shoppings', '{palestra,treinamento}', 9, 11, null, null, null, 75, false, null, null, null, 'base_historica'),
('Formaturas (1º semestre)', 'corporativo', 'Colações e bailes de formatura do fim do 2º semestre letivo.', 'Comissões de formatura, empresas de formatura e faculdades', '{mestre_cerimonias,palestra}', 1, 2, null, null, null, 120, false, null, null, null, 'base_historica'),
('Formaturas (2º semestre)', 'corporativo', 'Colações e bailes de formatura do fim do 1º semestre letivo.', 'Comissões de formatura, empresas de formatura e faculdades', '{mestre_cerimonias,palestra}', 7, 8, null, null, null, 120, false, null, null, null, 'base_historica'),
('Semana do Meio Ambiente nas empresas', 'corporativo', 'Ações de sustentabilidade em torno do Dia Mundial do Meio Ambiente (5/6).', 'ESG, sustentabilidade e RH', '{palestra}', 6, 6, 5, null, null, 75, false, null, null, null, 'base_historica'),
('Semana do Servidor Público', 'corporativo', 'Órgãos públicos celebram o Dia do Servidor (28/10) com programação para servidores.', 'Gestão de pessoas de órgãos públicos, tribunais e prefeituras', '{palestra,pocket_show,stand_up}', 10, 10, 28, null, null, 90, false, null, null, null, 'base_historica'),
('Dia das Crianças nas empresas', 'corporativo', 'Eventos para filhos de colaboradores e ações de marca.', 'RH, endomarketing e marketing de shoppings', '{intervencao,pocket_show}', 10, 10, 12, null, null, 75, false, null, null, null, 'base_historica'),
-- Campanhas de saúde
('Janeiro Branco (saúde mental)', 'campanha', 'Campanha de saúde mental: palestras para colaboradores.', 'RH, qualidade de vida e SESMT', '{palestra}', 1, 1, null, null, null, 60, false, null, null, null, 'base_historica'),
('Maio Amarelo (segurança no trânsito)', 'campanha', 'Campanha de segurança no trânsito, forte em transportadoras e indústrias.', 'SESMT, frotas e RH', '{palestra,intervencao}', 5, 5, null, null, null, 60, false, null, null, null, 'base_historica'),
('Setembro Amarelo (valorização da vida)', 'campanha', 'Prevenção ao suicídio e saúde emocional.', 'RH, qualidade de vida, escolas e órgãos públicos', '{palestra}', 9, 9, null, null, null, 60, false, null, null, null, 'base_historica'),
('Outubro Rosa', 'campanha', 'Prevenção do câncer de mama: eventos internos e ações de marca.', 'RH, saúde corporativa, hospitais e operadoras', '{palestra,pocket_show,intervencao}', 10, 10, null, null, null, 75, false, null, null, null, 'base_historica'),
('Novembro Azul', 'campanha', 'Saúde do homem e prevenção do câncer de próstata.', 'RH, saúde corporativa e operadoras', '{palestra,stand_up}', 11, 11, null, null, null, 75, false, null, null, null, 'base_historica'),
-- Datas comemorativas e profissões
('Dia do Farmacêutico (20/1)', 'data_profissional', null, 'Conselho e sindicatos de farmacêuticos, redes de farmácia, indústria farmacêutica', '{palestra,mestre_cerimonias}', 1, 1, 20, null, null, 60, false, null, null, null, 'base_historica'),
('Dia do Publicitário (1/2)', 'data_profissional', null, 'Agências, associações de propaganda e veículos', '{palestra,stand_up}', 2, 2, 1, null, null, 60, false, null, null, null, 'base_historica'),
('Dia Internacional da Mulher (8/3)', 'data_profissional', 'Uma das datas mais procuradas para palestras e eventos internos.', 'RH, diversidade, órgãos públicos, entidades e shoppings', '{palestra,pocket_show,mestre_cerimonias}', 3, 3, 8, null, null, 75, false, null, null, null, 'base_historica'),
('Data Magna do Ceará (25/3)', 'regional', 'Feriado estadual: abolição da escravatura no Ceará (1884).', 'Governo do estado, prefeituras e entidades culturais', '{pocket_show,palestra}', 3, 3, 25, null, null, 75, false, 'Ceará', 'CE', null, 'base_historica'),
('Dia do Jornalista (7/4)', 'data_profissional', null, 'Sindicatos, veículos e assessorias de imprensa', '{palestra}', 4, 4, 7, null, null, 60, false, null, null, null, 'base_historica'),
('Aniversário de Fortaleza (13/4)', 'regional', 'Programação oficial e ações de marcas na cidade.', 'Prefeitura de Fortaleza, shoppings e marcas locais', '{pocket_show,mestre_cerimonias,intervencao}', 4, 4, 13, null, null, 90, false, 'Fortaleza', 'CE', null, 'base_historica'),
('Dia do Trabalhador (1/5)', 'data_profissional', null, 'RH, sindicatos e órgãos públicos', '{pocket_show,palestra}', 5, 5, 1, null, null, 60, false, null, null, null, 'base_historica'),
('Dia do Enfermeiro (12/5)', 'data_profissional', null, 'Hospitais, conselho e sindicatos de enfermagem', '{palestra,pocket_show}', 5, 5, 12, null, null, 60, false, null, null, null, 'base_historica'),
('Dia das Mães', 'data_profissional', 'Segundo domingo de maio: eventos internos, shoppings e varejo.', 'RH, endomarketing, shoppings e varejo', '{pocket_show,palestra,intervencao}', 5, 5, null, 2, 0, 75, false, null, null, null, 'base_historica'),
('Dia do Profissional de RH (3/6)', 'data_profissional', null, 'Associações e núcleos de RH, consultorias', '{palestra}', 6, 6, 3, null, null, 60, false, null, null, null, 'base_historica'),
('Dia Nacional de Prevenção de Acidentes do Trabalho (27/7)', 'data_profissional', null, 'SESMT, indústrias e construtoras', '{palestra}', 7, 7, 27, null, null, 60, false, null, null, null, 'base_historica'),
('Dia dos Pais', 'data_profissional', 'Segundo domingo de agosto.', 'RH, shoppings e varejo', '{pocket_show,stand_up,palestra}', 8, 8, null, 2, 0, 75, false, null, null, null, 'base_historica'),
('Dia do Advogado (11/8)', 'data_profissional', null, 'OAB, escritórios e departamentos jurídicos', '{palestra,mestre_cerimonias,pocket_show}', 8, 8, 11, null, null, 60, false, null, null, null, 'base_historica'),
('Dia do Psicólogo e do Corretor de Imóveis (27/8)', 'data_profissional', null, 'Conselhos de psicologia; imobiliárias, Creci e construtoras', '{palestra,pocket_show}', 8, 8, 27, null, null, 60, false, null, null, null, 'base_historica'),
('Dia do Bancário (28/8)', 'data_profissional', null, 'Bancos, cooperativas de crédito e sindicatos', '{palestra,pocket_show}', 8, 8, 28, null, null, 60, false, null, null, null, 'base_historica'),
('Dia do Nutricionista (31/8)', 'data_profissional', null, 'Conselho de nutrição, hospitais e indústria de alimentos', '{palestra}', 8, 8, 31, null, null, 60, false, null, null, null, 'base_historica'),
('Dia do Administrador (9/9)', 'data_profissional', null, 'Conselho de administração e faculdades', '{palestra}', 9, 9, 9, null, null, 60, false, null, null, null, 'base_historica'),
('Dia do Cliente (15/9)', 'data_profissional', 'Ações de relacionamento com clientes no varejo e em serviços.', 'Marketing, varejo, shoppings e bancos', '{pocket_show,intervencao,mestre_cerimonias}', 9, 9, 15, null, null, 75, false, null, null, null, 'base_historica'),
('Dia do Contador (22/9)', 'data_profissional', null, 'Conselho de contabilidade, sindicatos e escritórios', '{palestra,pocket_show}', 9, 9, 22, null, null, 60, false, null, null, null, 'base_historica'),
('Dia da Secretária (30/9)', 'data_profissional', null, 'RH e sindicatos de secretariado', '{palestra,pocket_show}', 9, 9, 30, null, null, 60, false, null, null, null, 'base_historica'),
('Dia do Vendedor (1/10)', 'data_profissional', 'Reconhecimento das equipes de vendas.', 'Diretoria comercial, varejo e concessionárias', '{palestra,stand_up,pocket_show}', 10, 10, 1, null, null, 60, false, null, null, null, 'base_historica'),
('Dia do Professor (15/10)', 'data_profissional', null, 'Escolas, faculdades, secretarias de educação', '{palestra,pocket_show}', 10, 10, 15, null, null, 75, false, null, null, null, 'base_historica'),
('Dia do Médico (18/10)', 'data_profissional', null, 'Hospitais, operadoras, cooperativas médicas e conselhos', '{palestra,pocket_show,mestre_cerimonias}', 10, 10, 18, null, null, 75, false, null, null, null, 'base_historica'),
('Dia do Dentista (25/10)', 'data_profissional', null, 'Conselho de odontologia, clínicas e cooperativas', '{palestra,pocket_show}', 10, 10, 25, null, null, 60, false, null, null, null, 'base_historica'),
('Dia do Engenheiro (11/12)', 'data_profissional', null, 'Crea, construtoras e indústrias', '{palestra,pocket_show}', 12, 12, 11, null, null, 60, false, null, null, null, 'base_historica'),
('Dia do Arquiteto (15/12)', 'data_profissional', null, 'CAU, escritórios e lojas de decoração', '{palestra}', 12, 12, 15, null, null, 60, false, null, null, null, 'base_historica'),
-- Entidades e feiras nacionais (mês típico das últimas edições: confirmar a data do ano)
('CONARH', 'entidade', 'Maior congresso de gestão de pessoas do país.', 'ABRH Brasil (organização) e empresas expositoras', '{palestra}', 8, 8, null, null, null, 150, true, 'São Paulo', 'SP', 'ABRH Brasil', 'base_historica'),
('Hospitalar', 'entidade', 'Feira e fórum da cadeia de saúde.', 'Organizadora, hospitais e indústria expositora', '{palestra,mestre_cerimonias}', 5, 5, null, null, null, 150, true, 'São Paulo', 'SP', null, 'base_historica'),
('APAS Show', 'entidade', 'Feira e congresso do setor supermercadista.', 'APAS e indústrias expositoras', '{palestra,mestre_cerimonias,pocket_show}', 5, 5, null, null, null, 150, true, 'São Paulo', 'SP', 'APAS', 'base_historica'),
('Febraban Tech', 'entidade', 'Congresso de tecnologia e inovação do setor bancário.', 'Febraban, bancos e patrocinadores', '{palestra,mestre_cerimonias}', 6, 6, null, null, null, 150, true, 'São Paulo', 'SP', 'Febraban', 'base_historica');
