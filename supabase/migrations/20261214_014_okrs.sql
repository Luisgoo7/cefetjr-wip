-- OKRs do projeto (aba gamificada): objetivos → resultados-chave (KRs) → check-ins.
-- Gerente do projeto e diretoria/cyber criam e editam; gerente, CS e diretoria fazem check-in; quem vê o projeto vê os OKRs.

create table public.okr_objetivos (
  id bigint generated always as identity primary key,
  projeto_id bigint not null references public.projetos (id) on delete cascade,
  titulo text not null,
  descricao text,
  periodo text,                                  -- ex.: "2026.2", "Sprint 3"
  ordem integer not null default 0,
  criado_por bigint references public.membros (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index okr_objetivos_projeto_idx on public.okr_objetivos (projeto_id, ordem);
create index okr_objetivos_criado_por_idx on public.okr_objetivos (criado_por);

create table public.okr_krs (
  id bigint generated always as identity primary key,
  objetivo_id bigint not null references public.okr_objetivos (id) on delete cascade,
  projeto_id bigint not null references public.projetos (id) on delete cascade,
  titulo text not null,
  unidade text,                                   -- %, R$, clientes, processos…
  valor_inicial numeric not null default 0,
  meta numeric not null,
  valor_atual numeric,
  peso numeric not null default 1 check (peso > 0),
  prazo date,
  ordem integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (meta <> valor_inicial)
);
create index okr_krs_objetivo_idx on public.okr_krs (objetivo_id, ordem);
create index okr_krs_projeto_idx on public.okr_krs (projeto_id);

create table public.okr_checkins (
  id bigint generated always as identity primary key,
  kr_id bigint not null references public.okr_krs (id) on delete cascade,
  valor numeric not null,
  comentario text,
  confianca smallint check (confianca between 1 and 5),   -- quão confiante em bater a meta
  registrado_por bigint references public.membros (id) on delete set null,
  registrado_em timestamptz not null default now()
);
create index okr_checkins_kr_idx on public.okr_checkins (kr_id, registrado_em);
create index okr_checkins_registrado_por_idx on public.okr_checkins (registrado_por);

create trigger okr_objetivos_updated before update on public.okr_objetivos for each row execute function public.set_updated_at();
create trigger okr_krs_updated before update on public.okr_krs for each row execute function public.set_updated_at();

-- projeto_id do KR sempre igual ao do objetivo
create or replace function private.okr_kr_projeto()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  select projeto_id into new.projeto_id from public.okr_objetivos where id = new.objetivo_id;
  return new;
end $$;
create trigger okr_krs_projeto before insert or update of objetivo_id on public.okr_krs
  for each row execute function private.okr_kr_projeto();

-- progresso 0..100 de um KR (funciona para "maior é melhor" e "menor é melhor": meta < inicial)
create or replace function public.okr_progresso(p_inicial numeric, p_meta numeric, p_atual numeric)
returns numeric language sql immutable set search_path = '' as $$
  select case when p_atual is null or p_meta = p_inicial then 0
              else greatest(0, least(100, round(100 * (p_atual - p_inicial) / (p_meta - p_inicial), 1))) end
$$;

-- check-in atualiza o valor atual do KR e registra na carteira
create or replace function private.okr_aplicar_checkin()
returns trigger language plpgsql security definer set search_path = '' as $$
declare k record; antes numeric; depois numeric;
begin
  select * into k from public.okr_krs where id = new.kr_id;
  antes := public.okr_progresso(k.valor_inicial, k.meta, k.valor_atual);
  update public.okr_krs set valor_atual = new.valor where id = new.kr_id;
  depois := public.okr_progresso(k.valor_inicial, k.meta, new.valor);
  perform private.registrar(k.projeto_id, 'indicador',
    'OKR · ' || k.titulo || ': ' || coalesce(k.valor_atual::text, '—') || ' → ' || new.valor || coalesce(' ' || k.unidade, '')
      || ' (' || depois || '%' || case when depois >= 100 and antes < 100 then ' · KR batido!' else '' end || ')',
    jsonb_build_object('kr_id', k.id, 'de', k.valor_atual, 'para', new.valor, 'progresso', depois));
  return new;
end $$;
create trigger okr_checkins_aplicar after insert on public.okr_checkins
  for each row execute function private.okr_aplicar_checkin();

revoke execute on all functions in schema private from public, anon;
grant execute on all functions in schema private to authenticated;

-- ---------- RLS ----------
alter table public.okr_objetivos enable row level security;
alter table public.okr_krs enable row level security;
alter table public.okr_checkins enable row level security;

create policy okr_obj_select on public.okr_objetivos for select to authenticated
  using ((select private.pode_ver_projeto(projeto_id)));
create policy okr_obj_write on public.okr_objetivos for all to authenticated
  using ((select private.pode_editar_escopo(projeto_id))) with check ((select private.pode_editar_escopo(projeto_id)));

create policy okr_kr_select on public.okr_krs for select to authenticated
  using ((select private.pode_ver_projeto(projeto_id)));
create policy okr_kr_write on public.okr_krs for all to authenticated
  using ((select private.pode_editar_escopo(projeto_id))) with check ((select private.pode_editar_escopo(projeto_id)));

create policy okr_ci_select on public.okr_checkins for select to authenticated
  using (kr_id in (select id from public.okr_krs));
create policy okr_ci_insert on public.okr_checkins for insert to authenticated
  with check (
    registrado_por = (select private.membro_atual())
    and exists (select 1 from public.okr_krs k where k.id = kr_id and (select private.pode_ver_projeto(k.projeto_id)))
  );
create policy okr_ci_delete on public.okr_checkins for delete to authenticated
  using ((select private.eh_diretor()) or registrado_por = (select private.membro_atual()));

revoke all on public.okr_objetivos, public.okr_krs, public.okr_checkins from anon;
