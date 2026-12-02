# Mapeamento RD Station CRM → Sancho Corporativo (proposta — aguardando inspeção da conta)

> Os nomes reais de usuários, etapas, fontes e campos personalizados serão preenchidos
> a partir de `npm run rd:inspecionar` (o relatório bruto fica fora do git).
> Nada aqui é gravado no RD: a sincronização é somente leitura.

## Princípio

| Dado | Dono da verdade | No sistema |
|---|---|---|
| Clientes, contatos, negociações, etapas, valores, donos | **RD Station** | espelho (só leitura) |
| Tarefas concluídas do RD (ligação, e-mail, reunião, WhatsApp) | **RD Station** | contam nas metas automaticamente |
| Atividades que o RD não registra (ligação rápida, ligação efetiva, indicação…) | Sancho Corporativo | lançamento manual em 2–3 toques |
| Metas, ritos, compromissos, planos de ação, conquistas, onboarding, KPIs | Sancho Corporativo | — |

## API

- v1: `https://crm.rdstation.com/api/v1`, token do usuário em `?token=` (variável `RD_STATION_TOKEN`, só no servidor).
- Limites: 120 req/min, 10.000 registros por consulta (sincronização incremental por `updated_at`).
- A visibilidade do token segue o nível do usuário no RD → usar o token de um usuário com visão **Geral** (gestor).

## Entidades

| RD (v1) | Tabela | Campos |
|---|---|---|
| `GET /users` | `rd_usuarios` → `agentes.rd_user_id` | id, name, email, active |
| `GET /deal_pipelines`, `/deal_stages` | `funis`, `funil_etapas` | id, name, order (+ probabilidade e fase da cascata definidas pela gestão) |
| `GET /organizations` | `clientes` | id, name, user (dono) → `dono_agente_id` |
| `GET /contacts` | `contatos` | id, name, title, emails, phones, organization |
| `GET /deals` | `oportunidades` | ver abaixo |
| `GET /tasks` | `rd_tarefas` → `atividades (fonte=rd)` | type, subject, date, done, done_date, user, deal |
| `GET /deal_sources` | `oportunidades.origem` | tabela de-para (abaixo) |
| `GET /deal_lost_reasons` | `oportunidades.motivo_perda` | obrigatório no rito quinzenal |

### Negociação (`deal`) → `oportunidades`

| RD | Sistema | Regra |
|---|---|---|
| `id` | `rd_id` | chave da sincronização |
| `name` | `nome` | |
| `organization.id` | `cliente_id` | |
| `user.id` | `agente_id` | via `agentes.rd_user_id` |
| `deal_stage.id` | `etapa_rd_id` | mudança de etapa grava `etapa_desde = agora` (alerta "parada há X dias") |
| `amount_total` | `valor` | |
| `win` (`true`/`false`/`null`) | `status` | ganha / perdida / aberta |
| `deal_lost_reason.name` | `motivo_perda` | |
| `deal_source.name` | `origem` | de-para abaixo |
| `closed_at` | `fechada_em` | base do faturamento do mês |
| `prediction_date` | `previsao_fechamento` | |
| `created_at`, `updated_at` | `criada_rd_em`, `atualizada_rd_em` | |
| campo personalizado **Data do evento** | `data_evento` | _a confirmar na inspeção_ |
| campo personalizado **Agenciado** | `talento_id` | casa com `talentos.nome` / `rd_valor_campo` |
| campo personalizado **Serviço/Formato** | `servico`, `linha` | _a confirmar — se não existir, propor criar no RD_ |
| demais campos personalizados | `campos_personalizados` (jsonb) | só exibição |

### Fonte → origem (comissionamento)

| Origem | Comissão (Manual v1.0) | Fontes típicas no RD |
|---|---|---|
| `ativo` | 10% da margem (20%) | Prospecção, LinkedIn, Evento/networking |
| `inbound` | 5% da margem | Site, Instagram, WhatsApp, E-mail, Agenciado repassou |
| `indicacao` | _a definir pela gestão_ | Indicação |

## Carteira (dono do cliente)

- Dono = `organization.user` no RD. A gestão altera o dono **no RD**; o sistema respeita.
- Oportunidade sem empresa: dono = responsável pela negociação.
- Agente que sai: `agentes.ativo = false`; a redistribuição em lote é feita no RD
  (Fase 2 avalia fazer pela API, com confirmação da gestão).

## Agentes

O time é o que está **ativo no RD Station** hoje. Cada usuário do RD vira um agente com papel
(`gestor` / `consultor` / `leitura`) definido pela gestão na primeira configuração.
