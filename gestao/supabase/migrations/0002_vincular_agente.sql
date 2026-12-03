-- No primeiro login, liga auth.users ao agente pré-cadastrado (mesmo e-mail).
-- Só o gestor cadastra agentes; ninguém se auto-cadastra (shouldCreateUser=false no login).
create or replace function vincular_agente() returns uuid
language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  update agentes a
     set auth_user_id = auth.uid()
   where a.auth_user_id is null
     and a.ativo
     and lower(a.email) = lower((select email from auth.users where id = auth.uid()))
  returning a.id into v_id;
  return coalesce(v_id, agente_atual());
end $$;

revoke all on function vincular_agente() from public;
grant execute on function vincular_agente() to authenticated;
