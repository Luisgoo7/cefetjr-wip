-- Sync só é chamado pelo Apps Script (anon + token secreto); usuários logados não precisam.
revoke execute on function public.sync_planilha(text, jsonb) from authenticated;
