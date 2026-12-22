-- Renomear membro pelo app sem perder a ligação com a planilha.
-- A planilha e o Pipefy reconhecem a pessoa pelo nome: o nome antigo vira apelido,
-- senão a próxima sincronização cadastraria a mesma pessoa de novo.
create or replace function private.renomear_membro()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  new.nome := regexp_replace(btrim(coalesce(new.nome, '')), '\s+', ' ', 'g');
  if new.nome = '' then
    raise exception 'Informe o nome.' using errcode = '23514';
  end if;
  -- só acento, maiúscula ou espaço mudou: a planilha continua reconhecendo
  if private.norm(new.nome) = private.norm(old.nome) then return new; end if;

  if exists (select 1 from public.membros where id <> new.id and private.norm(nome) = private.norm(new.nome))
     or exists (select 1 from public.membro_apelidos where membro_id <> new.id and apelido = private.norm(new.nome)) then
    raise exception 'Já existe outra pessoa com esse nome.' using errcode = '23505';
  end if;
  if private.norm(old.nome) is not null then
    insert into public.membro_apelidos (apelido, membro_id) values (private.norm(old.nome), new.id)
      on conflict (apelido) do update set membro_id = excluded.membro_id;
  end if;
  return new;
end $$;
revoke execute on function private.renomear_membro() from public, anon, authenticated;

create trigger membros_renomear before update of nome on public.membros
  for each row when (new.nome is distinct from old.nome)
  execute function private.renomear_membro();
