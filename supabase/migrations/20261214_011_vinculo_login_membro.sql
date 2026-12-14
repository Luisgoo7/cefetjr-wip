-- Login ↔ membro: só cria conta quem tem e-mail cadastrado pelo diretor em public.membros.
-- Ao criar a conta, o usuário é ligado automaticamente ao membro.

create or replace function private.vincular_usuario()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_id bigint;
begin
  select id into v_id from public.membros
  where email = new.email::extensions.citext and ativo and user_id is null;
  if v_id is null then
    raise exception 'E-mail não autorizado. Peça ao diretor para cadastrar seu e-mail.' using errcode = '42501';
  end if;
  update public.membros set user_id = new.id where id = v_id;
  return new;
end $$;

create trigger vincular_usuario_ao_membro after insert on auth.users
  for each row execute function private.vincular_usuario();

-- dados do usuário logado (papel, membro) para o app
create or replace function public.eu()
returns table (membro_id bigint, nome text, papel public.papel_app, email text)
language sql stable security definer set search_path = '' as $$
  select id, nome, papel, email::text from public.membros where user_id = (select auth.uid()) and ativo
$$;
revoke execute on function public.eu() from public, anon;
grant execute on function public.eu() to authenticated;
