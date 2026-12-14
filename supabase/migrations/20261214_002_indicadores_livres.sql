-- Gerente com liberdade para criar indicadores: definição livre + histórico de medições

alter table public.indicadores_personalizados
  add column unidade text,                         -- %, R$, dias, nota, livre
  add column formula text,                         -- descrição/fórmula livre de como calcular
  add column periodicidade text,                   -- semanal, mensal, por entrega... livre
  add column sentido text not null default 'maior_melhor'
    check (sentido in ('maior_melhor', 'menor_melhor', 'neutro')),
  add column ativo boolean not null default true;

create table public.indicador_medicoes (
  id bigint generated always as identity primary key,
  indicador_id bigint not null references public.indicadores_personalizados (id) on delete cascade,
  valor numeric not null,
  referencia date not null default current_date,
  observacao text,
  registrado_por bigint references public.membros (id) on delete set null,
  registrado_em timestamptz not null default now()
);
create index indicador_medicoes_indicador_idx on public.indicador_medicoes (indicador_id, referencia);
create index indicador_medicoes_registrado_por_idx on public.indicador_medicoes (registrado_por);

-- quem pode mexer no indicador: diretor ou o criador
create or replace function private.pode_editar_indicador(p_indicador bigint)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select private.eh_diretor()), false)
      or exists (select 1 from public.indicadores_personalizados i
                 where i.id = p_indicador and i.criado_por = (select private.membro_atual()))
$$;
revoke execute on all functions in schema private from public, anon;
grant execute on all functions in schema private to authenticated;

alter table public.indicador_medicoes enable row level security;

-- vê medição quem enxerga o indicador (RLS de indicadores_personalizados aplica no subselect)
create policy medicoes_select on public.indicador_medicoes for select to authenticated
  using (indicador_id in (select id from public.indicadores_personalizados));
create policy medicoes_insert on public.indicador_medicoes for insert to authenticated
  with check ((select private.pode_editar_indicador(indicador_id)) and registrado_por = (select private.membro_atual()));
create policy medicoes_update on public.indicador_medicoes for update to authenticated
  using ((select private.pode_editar_indicador(indicador_id)))
  with check ((select private.pode_editar_indicador(indicador_id)));
create policy medicoes_delete on public.indicador_medicoes for delete to authenticated
  using ((select private.pode_editar_indicador(indicador_id)));

revoke all on public.indicador_medicoes from anon;
