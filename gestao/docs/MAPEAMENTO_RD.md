# Mapeamento RD Station CRM → Sancho Corporativo (regras)

> Versão pública, só com as regras. Nomes, volumes e IDs da conta ficam em
> `docs/MAPEAMENTO_RD_privado.md` e `supabase/seed/03_mapeamento_rd_privado.sql` (fora do git).

Sincronização **somente leitura** no RD (API v1, token via `RD_STATION_TOKEN`).

## Regras

| RD | Sistema | Regra |
|---|---|---|
| campo de negociação **Agente** (opção) | `oportunidades.agente_id` | a conta usa um usuário único no RD; o agente vem deste campo, via `agentes.rd_nome_agente` |
| campo **Agenciado** (texto livre) + produtos com nome de talento | `talentos_ids`, `talento_id`, `agenciado_texto` | nome, apelido (`talentos.apelidos`), primeiro nome único ou erro de digitação de até 2 letras |
| produtos da negociação | `servico`, `linha`, `produtos` | de-para por nome do produto (configurável) |
| fonte | `origem` (ativo / inbound / indicação) | de-para configurável; define o percentual de comissão |
| etapa | `etapa_rd_id` + histórico | probabilidade e fase da cascata definidas no sistema |
| `closed_at` | `fechada_em` | base do faturamento |
| `prediction_date` | `previsao_fechamento` | projeção = faturado + pipeline ponderado previsto no mês |
| tarefas pendentes | agenda de follow-up (tela Hoje) | responsável = agente da negociação |
| tarefas concluídas | `atividades` (fonte = rd) | contam como follow-up; sem lançar de novo |

## Carteira

Dono do cliente = agente da **primeira negociação** da empresa (quem iniciou a tratativa),
recalculado a cada sincronização, exceto quando a gestão fixa o dono manualmente (`clientes.dono_manual`).
