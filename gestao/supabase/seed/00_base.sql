-- Dados de configuração (sem informação sensível). Idempotente.

-- Métricas da cascata (funil de atividades)
insert into metricas (codigo, nome, grupo, unidade, ordem) values
  ('ligacoes',              'Ligações realizadas',          'atividade',      'quantidade', 10),
  ('ligacoes_efetivas',     'Ligações efetivas (decisor)',  'atividade',      'quantidade', 11),
  ('whatsapp',              'Mensagens / WhatsApp',         'atividade',      'quantidade', 12),
  ('emails',                'E-mails',                      'atividade',      'quantidade', 13),
  ('followups',             'Follow-ups',                   'atividade',      'quantidade', 14),
  ('reunioes_agendadas',    'Reuniões agendadas',           'avanco',         'quantidade', 20),
  ('reunioes_realizadas',   'Reuniões realizadas',          'avanco',         'quantidade', 21),
  ('briefings',             'Briefings recebidos',          'avanco',         'quantidade', 22),
  ('propostas',             'Propostas enviadas',           'proposta',       'quantidade', 30),
  ('valor_proposto',        'Valor total proposto',         'proposta',       'moeda',      31),
  ('contratos',             'Contratos fechados',           'fechamento',     'quantidade', 40),
  ('faturamento',           'Faturamento',                  'fechamento',     'moeda',      41),
  ('ticket_medio',          'Ticket médio',                 'fechamento',     'moeda',      42),
  ('indicacoes_solicitadas','Indicações solicitadas',       'relacionamento', 'quantidade', 50),
  ('indicacoes_recebidas',  'Indicações recebidas',         'relacionamento', 'quantidade', 51),
  ('clientes_reativados',   'Clientes reativados',          'relacionamento', 'quantidade', 52)
on conflict (codigo) do update set nome = excluded.nome, grupo = excluded.grupo, unidade = excluded.unidade, ordem = excluded.ordem;

-- Reconhecimentos (sugestões iniciais; a decisão final é do time — editável no Admin)
insert into reconhecimentos (nivel, titulo, descricao)
select * from (values
  ('base',      'Destaque no painel',            'Destaque no painel e menção na reunião semanal'),
  ('desafio',   'Folga ou vale-experiência',     'Um dia de folga ou vale-experiência (jantar, cinema)'),
  ('superacao', 'Bônus',                         'Bônus em dinheiro ou percentual extra de comissão'),
  ('coletiva',  'Experiência do time',           'Confraternização ou experiência em grupo'),
  ('especial',  'Rei/Rainha das ligações',       'Maior número de ligações do mês'),
  ('especial',  'Maior ticket médio',            'Maior ticket médio do mês'),
  ('especial',  'Cliente reativado do mês',      'Melhor reativação de cliente do mês')
) v(nivel, titulo, descricao)
where not exists (select 1 from reconhecimentos);

-- Configurações
insert into configuracoes (chave, valor) values
  ('dias_oportunidade_parada', '7'),
  ('dias_cliente_sem_contato', '60'),
  ('margem_sancho_percentual', '20'),
  ('comissao_ativa_percentual', '10'),
  ('comissao_passiva_percentual', '5'),
  ('rito_semanal', '{"dia_semana": 1, "hora": "09:00"}'),
  ('rito_quinzenal', '{"dia_semana": 5, "hora": "10:00"}'),
  ('taxas_conversao_padrao', '{"efetividade_ligacao": 0.30, "efetiva_para_reuniao": 0.25, "reuniao_para_proposta": 0.70, "proposta_para_contrato": 0.30}')
on conflict (chave) do nothing;

-- Trilha de onboarding (títulos; conteúdo será preenchido a partir do roteiro de 16 páginas)
insert into onboarding_etapas (ordem, titulo, conteudo)
select * from (values
  (1, 'Conhecer a Sancho',            'História (desde 2016), o nome Sancho Pança, valores e áreas de atuação: palestras, apresentações, publicidade e intervenções artísticas.'),
  (2, 'Conhecer os agenciados',       'Diferenciais, narrativa de venda e tickets de cada talento do cast.'),
  (3, 'Ferramentas e fluxo interno',  'RD Station CRM, WhatsApp, Notion e Simplifica.'),
  (4, 'Processo comercial',           'Pré-venda, fechamento e pós-venda. Regras financeiras e de comissionamento.'),
  (5, 'Pesquisar e prospectar',       'Perfil de lead, abordagem e cadência.'),
  (6, 'Primeiros 30 dias',            'Ações práticas e métricas de bússola.')
) v(ordem, titulo, conteudo)
where not exists (select 1 from onboarding_etapas);
