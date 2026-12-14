-- Cada projeto da CEFET Jr. tem um pipe próprio no Pipefy ("[PJT] <nome>"); cards = tarefas/entregas.
-- Vínculo automático por nome (só os casos seguros); os demais o diretor liga no app.
create or replace function public.validar_token_sync(p_token text)
returns boolean language sql stable security definer set search_path = '' as $$
  select p_token is not null and p_token = (select valor from private.config where chave = 'sync_token')
$$;
revoke execute on function public.validar_token_sync(text) from public, anon, authenticated;
grant execute on function public.validar_token_sync(text) to service_role;

alter table public.projetos add column pipefy_pipe_id text unique;
update public.projetos p set pipefy_pipe_id = v.pipe
from (values (9,'306013476'),(11,'306566109'),(12,'306590223'),(13,'306599663'),(14,'306700005'),(15,'306789288'),
             (16,'306797107'),(17,'306823702'),(19,'306367201'),(23,'307285678'),(24,'307153766'),(26,'307221674'),
             (28,'307251493'),(30,'307274894'),(31,'307322430'),(34,'307425109'),(38,'307397862'),(39,'307425107')) v(id, pipe)
where p.id = v.id;
