-- Sincronização automática com o Pipefy: de hora em hora (minuto 7).
-- O token é lido de private.config na hora da execução (não fica gravado no agendamento).
create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

create or replace function private.disparar_sync_pipefy()
returns bigint language sql security definer set search_path = '' as $$
  select net.http_post(
    url := 'https://jphefjhyvufsjcwyhwai.supabase.co/functions/v1/pipefy?acao=sincronizar',
    headers := jsonb_build_object('Content-Type', 'application/json',
                                  'x-sync-token', (select valor from private.config where chave = 'sync_token')),
    body := '{}'::jsonb,
    timeout_milliseconds := 290000
  )
$$;
revoke execute on function private.disparar_sync_pipefy() from public, anon, authenticated;

select cron.schedule('sync-pipefy-hora-em-hora', '7 * * * *', $$select private.disparar_sync_pipefy()$$);
