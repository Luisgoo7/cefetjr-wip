-- Mesclar membro duplicado (erro de digitação na planilha) no membro correto.
-- O nome do duplicado vira apelido, então o próximo sync já cai no membro certo.
create or replace function public.mesclar_membros(p_origem bigint, p_destino bigint)
returns void language plpgsql security definer set search_path = '' as $$
declare v_nome text;
begin
  if (select auth.uid()) is not null and not (select private.eh_diretor()) then
    raise exception 'apenas diretor/cyber pode mesclar membros' using errcode = '42501';
  end if;
  if p_origem = p_destino then return; end if;
  select nome into v_nome from public.membros where id = p_origem;

  insert into public.projeto_membros (projeto_id, membro_id, funcao)
    select projeto_id, p_destino, funcao from public.projeto_membros where membro_id = p_origem
    on conflict do nothing;
  insert into public.atuacoes_internas (membro_id, descricao)
    select p_destino, descricao from public.atuacoes_internas where membro_id = p_origem
    on conflict do nothing;
  update public.avaliacoes_cs set registrado_por = p_destino where registrado_por = p_origem;
  update public.indicadores_personalizados set criado_por = p_destino where criado_por = p_origem;
  update public.indicador_medicoes set registrado_por = p_destino where registrado_por = p_origem;
  update public.membro_apelidos set membro_id = p_destino where membro_id = p_origem;

  delete from public.membros where id = p_origem;
  insert into public.membro_apelidos values (private.norm(v_nome), p_destino)
    on conflict (apelido) do update set membro_id = excluded.membro_id;
end $$;
revoke execute on function public.mesclar_membros(bigint, bigint) from public, anon;
grant execute on function public.mesclar_membros(bigint, bigint) to authenticated;
