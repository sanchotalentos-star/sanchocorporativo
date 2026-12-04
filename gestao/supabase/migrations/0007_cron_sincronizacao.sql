-- Sincronização RD → Supabase de hora em hora (minuto 7), chamando o app no Render.
-- O segredo é o CRON_SECRET do app (substitua ao aplicar; não versionar o valor real).
create extension if not exists pg_net;
create extension if not exists pg_cron;

select cron.schedule(
  'sincronizar-rd',
  '7 * * * *',
  $$ select net.http_get(
       url := 'https://sancho-gestao.onrender.com/api/cron/sync',
       headers := jsonb_build_object('Authorization', 'Bearer <CRON_SECRET>'),
       timeout_milliseconds := 120000
     ); $$
);
