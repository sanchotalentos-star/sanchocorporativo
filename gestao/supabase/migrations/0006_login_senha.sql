-- Login por e-mail e senha (sem envio de e-mail).
-- * O gestor redefine a senha de um agente pelo app; a pessoa troca no próximo login.
-- * A marca "trocar_senha" fica no metadado do usuário (raw_user_meta_data).

create or replace function redefinir_senha(p_agente uuid, p_senha text) returns void
language plpgsql security definer set search_path = public, extensions as $$
declare v_auth uuid;
begin
  if not eh_gestor() then raise exception 'Só a gestão pode redefinir senhas.'; end if;
  if length(coalesce(p_senha, '')) < 8 then raise exception 'A senha precisa de ao menos 8 caracteres.'; end if;
  select auth_user_id into v_auth from agentes where id = p_agente;
  if v_auth is null then raise exception 'Este agente ainda não tem acesso criado.'; end if;
  update auth.users
     set encrypted_password = crypt(p_senha, gen_salt('bf')),
         raw_user_meta_data = coalesce(raw_user_meta_data, '{}'::jsonb) || '{"trocar_senha": true}'::jsonb,
         updated_at = now()
   where id = v_auth;
  insert into audit_log (entidade, entidade_id, acao, usuario_id)
  values ('agentes', p_agente::text, 'redefinir_senha', agente_atual());
end $$;

revoke all on function redefinir_senha(uuid, text) from public, anon;
grant execute on function redefinir_senha(uuid, text) to authenticated;

revoke all on function vincular_agente() from anon;
