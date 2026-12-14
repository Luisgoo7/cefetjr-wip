-- CEFET Jr. WIP: schema inicial, papéis e RLS
-- Papéis: diretor (vê/edita tudo), gerente (só projetos onde é gerente),
--         cs (só projetos onde é CS; único que registra NPS/C-SAT/CES), consultor (sem acesso ao app por ora)

create extension if not exists citext with schema extensions;

create type public.papel_app as enum ('diretor', 'gerente', 'cs', 'consultor');
create type public.funcao_projeto as enum ('gerente', 'consultor', 'de_mentor', 'orientador', 'cs');
create type public.tipo_avaliacao as enum ('nps', 'csat', 'ces');
create type public.etapa_avaliacao as enum ('intermediaria', 'final');

-- ---------- membros ----------
create table public.membros (
  id bigint generated always as identity primary key,
  nome text not null unique,
  email extensions.citext unique,
  cargo text,
  papel public.papel_app not null default 'consultor',
  user_id uuid unique references auth.users (id) on delete set null,
  disponibilidade_projetos integer,
  ativo boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------- projetos (dono: planilha, via sync) ----------
create table public.projetos (
  id bigint generated always as identity primary key,
  nome text not null unique,
  servico text,
  total_previsto numeric,
  total_executado numeric,
  inicio date,
  termino date,
  status text,
  idp numeric,
  eficiencia_okr numeric,
  eficiencia_por_membro numeric,
  interno boolean not null default false,
  origem text not null default 'planilha' check (origem in ('planilha', 'app')),
  sincronizado_em timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index projetos_status_idx on public.projetos (status);

-- ---------- equipe do projeto ----------
create table public.projeto_membros (
  projeto_id bigint not null references public.projetos (id) on delete cascade,
  membro_id bigint not null references public.membros (id) on delete cascade,
  funcao public.funcao_projeto not null,
  primary key (projeto_id, membro_id, funcao)
);
create index projeto_membros_membro_idx on public.projeto_membros (membro_id, funcao);

-- ---------- avaliações do CS (dono: app) ----------
create table public.avaliacoes_cs (
  id bigint generated always as identity primary key,
  projeto_id bigint not null references public.projetos (id) on delete cascade,
  tipo public.tipo_avaliacao not null,
  etapa public.etapa_avaliacao not null default 'final',
  valor numeric not null,
  observacao text,
  origem text not null default 'app' check (origem in ('planilha', 'app')),
  registrado_por bigint references public.membros (id) on delete set null,
  registrado_em timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index avaliacoes_cs_projeto_idx on public.avaliacoes_cs (projeto_id, tipo);
create index avaliacoes_cs_registrado_por_idx on public.avaliacoes_cs (registrado_por);

-- ---------- atuações internas (aba Alocações) ----------
create table public.atuacoes_internas (
  id bigint generated always as identity primary key,
  membro_id bigint not null references public.membros (id) on delete cascade,
  descricao text not null,
  unique (membro_id, descricao)
);

-- ---------- indicadores personalizados (gerente/diretor) ----------
create table public.indicadores_personalizados (
  id bigint generated always as identity primary key,
  projeto_id bigint references public.projetos (id) on delete cascade,
  nome text not null,
  descricao text,
  valor numeric,
  meta numeric,
  criado_por bigint not null references public.membros (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index indicadores_projeto_idx on public.indicadores_personalizados (projeto_id);
create index indicadores_criado_por_idx on public.indicadores_personalizados (criado_por);

-- ---------- updated_at ----------
create or replace function public.set_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin new.updated_at = now(); return new; end $$;

create trigger membros_updated before update on public.membros for each row execute function public.set_updated_at();
create trigger projetos_updated before update on public.projetos for each row execute function public.set_updated_at();
create trigger avaliacoes_updated before update on public.avaliacoes_cs for each row execute function public.set_updated_at();
create trigger indicadores_updated before update on public.indicadores_personalizados for each row execute function public.set_updated_at();

-- ---------- helpers de RLS (schema privado, não exposto na API) ----------
create schema if not exists private;
grant usage on schema private to authenticated;

create or replace function private.membro_atual()
returns bigint language sql stable security definer set search_path = '' as $$
  select id from public.membros where user_id = (select auth.uid()) and ativo
$$;

create or replace function private.papel_atual()
returns public.papel_app language sql stable security definer set search_path = '' as $$
  select papel from public.membros where user_id = (select auth.uid()) and ativo
$$;

create or replace function private.eh_diretor()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select papel = 'diretor' from public.membros where user_id = (select auth.uid()) and ativo), false)
$$;

-- projetos em que o usuário atual tem a função dada (gerente/cs)
create or replace function private.meus_projetos(p_funcao public.funcao_projeto)
returns setof bigint language sql stable security definer set search_path = '' as $$
  select pm.projeto_id
  from public.projeto_membros pm
  join public.membros m on m.id = pm.membro_id
  where m.user_id = (select auth.uid()) and m.ativo and pm.funcao = p_funcao
$$;

create or replace function private.pode_ver_projeto(p_projeto bigint)
returns boolean language sql stable security definer set search_path = '' as $$
  select private.eh_diretor()
      or exists (
        select 1 from public.projeto_membros pm
        join public.membros m on m.id = pm.membro_id
        where pm.projeto_id = p_projeto and m.user_id = (select auth.uid()) and m.ativo
          and (
            (pm.funcao = 'gerente' and m.papel in ('gerente', 'diretor'))
            or (pm.funcao = 'cs' and m.papel in ('cs', 'diretor'))
          )
      )
$$;

revoke execute on all functions in schema private from public, anon;
grant execute on all functions in schema private to authenticated;

-- ---------- RLS ----------
alter table public.membros enable row level security;
alter table public.projetos enable row level security;
alter table public.projeto_membros enable row level security;
alter table public.avaliacoes_cs enable row level security;
alter table public.atuacoes_internas enable row level security;
alter table public.indicadores_personalizados enable row level security;

-- membros: todo logado vê a lista (nomes); só diretor altera
create policy membros_select on public.membros for select to authenticated using (true);
create policy membros_diretor_all on public.membros for all to authenticated
  using ((select private.eh_diretor())) with check ((select private.eh_diretor()));

-- projetos: diretor tudo; gerente/CS só os seus. Escrita: diretor; gerente edita os seus.
create policy projetos_select on public.projetos for select to authenticated
  using ((select private.eh_diretor()) or id in (select private.meus_projetos('gerente')) or id in (select private.meus_projetos('cs')));
create policy projetos_diretor_write on public.projetos for all to authenticated
  using ((select private.eh_diretor())) with check ((select private.eh_diretor()));
create policy projetos_gerente_update on public.projetos for update to authenticated
  using ((select private.papel_atual()) = 'gerente' and id in (select private.meus_projetos('gerente')))
  with check ((select private.papel_atual()) = 'gerente' and id in (select private.meus_projetos('gerente')));

-- equipe: vê quem vê o projeto; só diretor altera
create policy projeto_membros_select on public.projeto_membros for select to authenticated
  using ((select private.eh_diretor()) or projeto_id in (select private.meus_projetos('gerente')) or projeto_id in (select private.meus_projetos('cs')));
create policy projeto_membros_diretor_all on public.projeto_membros for all to authenticated
  using ((select private.eh_diretor())) with check ((select private.eh_diretor()));

-- avaliações: vê quem vê o projeto; escreve só o CS do projeto (e diretor)
create policy avaliacoes_select on public.avaliacoes_cs for select to authenticated
  using ((select private.eh_diretor()) or projeto_id in (select private.meus_projetos('gerente')) or projeto_id in (select private.meus_projetos('cs')));
create policy avaliacoes_cs_insert on public.avaliacoes_cs for insert to authenticated
  with check (
    (select private.eh_diretor())
    or ((select private.papel_atual()) = 'cs' and projeto_id in (select private.meus_projetos('cs')) and registrado_por = (select private.membro_atual()))
  );
create policy avaliacoes_cs_update on public.avaliacoes_cs for update to authenticated
  using ((select private.eh_diretor()) or ((select private.papel_atual()) = 'cs' and projeto_id in (select private.meus_projetos('cs'))))
  with check ((select private.eh_diretor()) or ((select private.papel_atual()) = 'cs' and projeto_id in (select private.meus_projetos('cs'))));
create policy avaliacoes_cs_delete on public.avaliacoes_cs for delete to authenticated
  using ((select private.eh_diretor()) or ((select private.papel_atual()) = 'cs' and projeto_id in (select private.meus_projetos('cs'))));

-- atuações internas: diretor vê/edita; cada um vê as suas
create policy atuacoes_select on public.atuacoes_internas for select to authenticated
  using ((select private.eh_diretor()) or membro_id = (select private.membro_atual()));
create policy atuacoes_diretor_all on public.atuacoes_internas for all to authenticated
  using ((select private.eh_diretor())) with check ((select private.eh_diretor()));

-- indicadores personalizados: gerente cria nos seus projetos; diretor tudo
create policy indicadores_select on public.indicadores_personalizados for select to authenticated
  using (
    (select private.eh_diretor()) or criado_por = (select private.membro_atual())
    or projeto_id in (select private.meus_projetos('gerente')) or projeto_id in (select private.meus_projetos('cs'))
  );
create policy indicadores_insert on public.indicadores_personalizados for insert to authenticated
  with check (
    (select private.eh_diretor())
    or ((select private.papel_atual()) = 'gerente' and criado_por = (select private.membro_atual())
        and (projeto_id is null or projeto_id in (select private.meus_projetos('gerente'))))
  );
create policy indicadores_update on public.indicadores_personalizados for update to authenticated
  using ((select private.eh_diretor()) or criado_por = (select private.membro_atual()))
  with check ((select private.eh_diretor()) or criado_por = (select private.membro_atual()));
create policy indicadores_delete on public.indicadores_personalizados for delete to authenticated
  using ((select private.eh_diretor()) or criado_por = (select private.membro_atual()));

-- anon não acessa nada
revoke all on all tables in schema public from anon;
