# Sancho Corporativo — Gestão Comercial

Sistema de rito de gestão comercial da Sancho Gestão de Carreiras.
**Espelho do RD Station CRM** (fonte de verdade de clientes, negociações, etapas e donos)
somado a metas em cascata, atividades diárias, ritos, engajamento, Curador de talentos,
onboarding e indicadores mensais da Sancho.

Stack: Next.js 15 (App Router) + TypeScript + Tailwind 4 + Supabase (Postgres, Auth, RLS).

## Estrutura

```
supabase/migrations/   schema do banco (0001 tabelas + RLS, 0002 vínculo de login)
supabase/seed/         00_base.sql (métricas, reconhecimentos, config, onboarding)
                       01_talentos_privado.sql  ← gerado da planilha, FORA do git
scripts/               rd-inspecionar.ts, gerar-seed-talentos.ts
src/lib/rd/            cliente da API v1 do RD Station CRM (somente leitura)
src/lib/farol.ts       farol único Sancho (vermelho ≤40 | amarelo 41–84 | verde 85–100 | vinho >100)
src/app/(app)/         telas autenticadas (Hoje, Pipeline, Carteira, Painel, Mais)
docs/                  plano, mapeamento RD
```

## Dados sensíveis

Este repositório é **público**. Cachês, clientes e respostas do RD **nunca** são versionados:
`data/`, `rd-inspecao/` e `supabase/seed/*_privado.sql` estão no `.gitignore`.

## Rodando

```bash
cp .env.example .env.local   # preencher Supabase e RD_STATION_TOKEN
npm install
npm run seed:talentos        # lê data/Cast_Sancho_SERVICOS.xlsx
npm run rd:inspecionar       # gera rd-inspecao/relatorio.md
npm test
npm run dev
```

Banco: aplicar `supabase/migrations/*.sql` em ordem e depois `supabase/seed/*.sql`.
Primeiro acesso: o gestor é cadastrado em `agentes` (e-mail + papel `gestor`); o login por
link mágico vincula automaticamente a conta ao agente com o mesmo e-mail.
