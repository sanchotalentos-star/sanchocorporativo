-- No Gmail, pontos na parte antes do @ não importam (wladson.sidney = wladsonsidney).
create or replace function normalizar_email(p text) returns text
language sql immutable as $$
  select case
    when lower(split_part(p, '@', 2)) in ('gmail.com', 'googlemail.com')
      then replace(split_part(lower(split_part(p, '@', 1)), '+', 1), '.', '') || '@gmail.com'
    else lower(trim(p))
  end;
$$;

create or replace function vincular_agente() returns uuid
language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  update agentes a
     set auth_user_id = auth.uid()
   where a.auth_user_id is null
     and a.ativo
     and normalizar_email(a.email) = normalizar_email((select email from auth.users where id = auth.uid()))
  returning a.id into v_id;
  return coalesce(v_id, agente_atual());
end $$;

revoke all on function vincular_agente() from public, anon;
grant execute on function vincular_agente() to authenticated;
