-- CS pode editar TODOS os indicadores dos projetos dele:
--   NPS/C-SAT/CES (já podia), IDP, Eficiência de OKR, Eficiência por Membro (colunas de projetos)
--   e indicadores personalizados + medições (inclusive os criados pelo gerente).
-- Demais colunas do projeto continuam fora do alcance do CS.

-- projetos: CS atualiza os seus...
create policy projetos_cs_update on public.projetos for update to authenticated
  using ((select private.papel_atual()) = 'cs' and id in (select private.meus_projetos('cs')))
  with check ((select private.papel_atual()) = 'cs' and id in (select private.meus_projetos('cs')));

-- ...mas só as colunas de indicador
create or replace function private.cs_so_indicadores()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (select private.papel_atual()) = 'cs' and (
       new.nome, new.servico, new.total_previsto, new.total_executado, new.inicio, new.termino,
       new.status, new.interno, new.origem, new.sincronizado_em
     ) is distinct from (
       old.nome, old.servico, old.total_previsto, old.total_executado, old.inicio, old.termino,
       old.status, old.interno, old.origem, old.sincronizado_em
     ) then
    raise exception 'CS só pode alterar indicadores do projeto (IDP, Eficiência de OKR, Eficiência por Membro)'
      using errcode = '42501';
  end if;
  return new;
end $$;
revoke execute on function private.cs_so_indicadores() from public, anon;

create trigger projetos_cs_so_indicadores before update on public.projetos
  for each row execute function private.cs_so_indicadores();

-- indicadores personalizados: CS cria/edita/apaga nos projetos dele
create or replace function private.pode_editar_indicador(p_indicador bigint)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select private.eh_diretor()), false)
      or exists (
        select 1 from public.indicadores_personalizados i
        where i.id = p_indicador
          and (
            i.criado_por = (select private.membro_atual())
            or ((select private.papel_atual()) = 'cs'
                and i.projeto_id in (select private.meus_projetos('cs')))
          )
      )
$$;

drop policy indicadores_insert on public.indicadores_personalizados;
create policy indicadores_insert on public.indicadores_personalizados for insert to authenticated
  with check (
    (select private.eh_diretor())
    or ((select private.papel_atual()) = 'gerente' and criado_por = (select private.membro_atual())
        and (projeto_id is null or projeto_id in (select private.meus_projetos('gerente'))))
    or ((select private.papel_atual()) = 'cs' and criado_por = (select private.membro_atual())
        and projeto_id in (select private.meus_projetos('cs')))
  );

drop policy indicadores_update on public.indicadores_personalizados;
create policy indicadores_update on public.indicadores_personalizados for update to authenticated
  using ((select private.pode_editar_indicador(id)))
  with check ((select private.pode_editar_indicador(id)));

drop policy indicadores_delete on public.indicadores_personalizados;
create policy indicadores_delete on public.indicadores_personalizados for delete to authenticated
  using ((select private.pode_editar_indicador(id)));
-- medições já usam private.pode_editar_indicador()
