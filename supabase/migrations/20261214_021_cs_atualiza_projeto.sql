-- Ajustes de permissão do CS (feedback do teste com o perfil CS):
-- 1) CS NÃO cria indicadores (continua medindo e editando os do projeto).
-- 2) CS atualiza o projeto: muda o status do projeto e mantém o escopo (cria itens, muda status).
--    Logo, Drive, nome, datas e valores continuam só com gerente/diretoria.

-- 1) criação de indicadores: diretoria ou gerente do projeto
drop policy if exists indicadores_insert on public.indicadores_personalizados;
create policy indicadores_insert on public.indicadores_personalizados for insert to authenticated
with check (
  (select private.eh_diretor())
  or ((select private.papel_atual()) = 'gerente'
      and criado_por = (select private.membro_atual())
      and (projeto_id is null or projeto_id in (select private.meus_projetos('gerente'))))
);

-- 2a) CS pode mudar o status; Drive passa a ser protegido também
create or replace function private.cs_so_indicadores() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select private.papel_atual()) = 'cs' and (
       new.nome, new.servico, new.total_previsto, new.total_executado, new.inicio, new.termino,
       new.interno, new.origem, new.sincronizado_em, new.logo_path, new.pipefy_pipe_id, new.drive_url
     ) is distinct from (
       old.nome, old.servico, old.total_previsto, old.total_executado, old.inicio, old.termino,
       old.interno, old.origem, old.sincronizado_em, old.logo_path, old.pipefy_pipe_id, old.drive_url
     ) then
    raise exception 'CS só pode alterar o status e os indicadores do projeto'
      using errcode = '42501';
  end if;
  return new;
end $$;

-- 2b) escopo: gerente, diretoria ou CS do projeto
create or replace function private.pode_atualizar_escopo(p_projeto bigint) returns boolean
language sql stable security definer set search_path = '' as $$
  select (select private.pode_editar_escopo(p_projeto))
      or ((select private.papel_atual()) = 'cs' and p_projeto in (select private.meus_projetos('cs')))
$$;
revoke all on function private.pode_atualizar_escopo(bigint) from public;
grant execute on function private.pode_atualizar_escopo(bigint) to authenticated;

drop policy if exists escopo_write on public.escopo_itens;
create policy escopo_write on public.escopo_itens for all to authenticated
using ((select private.pode_atualizar_escopo(projeto_id)))
with check ((select private.pode_atualizar_escopo(projeto_id)));
