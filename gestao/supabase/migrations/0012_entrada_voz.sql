-- Entrada por voz (artefato do Claude → /voz): o time registra leads e planos de ação.
-- Atividades já tinham insert próprio; reuniões (ata do rito) seguem só com o gestor.
create policy time_insert on leads_entrada for insert to authenticated with check (agente_atual() is not null);
create policy time_insert on planos_acao for insert to authenticated with check (agente_atual() is not null);
