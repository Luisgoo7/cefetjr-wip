-- Perfil Cyber (suporte): acesso total, igual ao diretor.
-- Rodado em duas etapas: o novo valor do enum precisa estar commitado antes de ser usado.

-- etapa 1
alter type public.papel_app add value if not exists 'cyber';

-- etapa 2
-- eh_diretor() passa a significar "acesso total" (diretor ou cyber); todas as policies já usam ela.
create or replace function private.eh_diretor()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select papel in ('diretor', 'cyber') from public.membros
                   where user_id = (select auth.uid()) and ativo), false)
$$;
comment on function private.eh_diretor() is 'Acesso total: papel diretor ou cyber (suporte)';

drop function if exists private.pode_ver_projeto(bigint); -- não usada
