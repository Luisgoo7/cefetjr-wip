-- Documentos do projeto (escopo etc.) + escopo estruturado para a visão do diretor.
--   Arquivos no Storage (bucket privado "projetos"), caminho: <projeto_id>/<arquivo>
--   Gerente do projeto anexa/edita; diretor/cyber tudo; CS do projeto visualiza.

-- ---------- bucket ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('projetos', 'projetos', false, 26214400, array[
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'image/png', 'image/jpeg'
])
on conflict (id) do nothing;

-- projeto do caminho "<id>/..." (null se o caminho não começar com número)
create or replace function private.projeto_do_caminho(p_nome text)
returns bigint language sql immutable set search_path = '' as $$
  select case when split_part(p_nome, '/', 1) ~ '^\d+$' then split_part(p_nome, '/', 1)::bigint end
$$;

create or replace function private.pode_editar_escopo(p_projeto bigint)
returns boolean language sql stable security definer set search_path = '' as $$
  select (select private.eh_diretor()) or p_projeto in (select private.meus_projetos('gerente'))
$$;

create or replace function private.pode_ver_projeto(p_projeto bigint)
returns boolean language sql stable security definer set search_path = '' as $$
  select (select private.eh_diretor())
      or p_projeto in (select private.meus_projetos('gerente'))
      or p_projeto in (select private.meus_projetos('cs'))
$$;

create policy projetos_arquivos_select on storage.objects for select to authenticated
  using (bucket_id = 'projetos' and (select private.pode_ver_projeto(private.projeto_do_caminho(name))));
create policy projetos_arquivos_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'projetos' and (select private.pode_editar_escopo(private.projeto_do_caminho(name))));
create policy projetos_arquivos_update on storage.objects for update to authenticated
  using (bucket_id = 'projetos' and (select private.pode_editar_escopo(private.projeto_do_caminho(name))))
  with check (bucket_id = 'projetos' and (select private.pode_editar_escopo(private.projeto_do_caminho(name))));
create policy projetos_arquivos_delete on storage.objects for delete to authenticated
  using (bucket_id = 'projetos' and (select private.pode_editar_escopo(private.projeto_do_caminho(name))));

-- ---------- documentos ----------
create table public.projeto_documentos (
  id bigint generated always as identity primary key,
  projeto_id bigint not null references public.projetos (id) on delete cascade,
  tipo text not null default 'escopo' check (tipo in ('escopo', 'proposta', 'contrato', 'entrega', 'outro')),
  titulo text not null,
  storage_path text not null unique,             -- caminho no bucket "projetos"
  versao integer not null default 1,
  atual boolean not null default true,           -- versão vigente daquele tipo
  observacao text,
  enviado_por bigint references public.membros (id) on delete set null,
  enviado_em timestamptz not null default now(),
  check (private.projeto_do_caminho(storage_path) = projeto_id)
);
create index projeto_documentos_projeto_idx on public.projeto_documentos (projeto_id, tipo, atual);
create index projeto_documentos_enviado_por_idx on public.projeto_documentos (enviado_por);

-- nova versão do mesmo tipo desativa a anterior e numera
create or replace function private.versionar_documento()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  select coalesce(max(versao), 0) + 1 into new.versao
  from public.projeto_documentos where projeto_id = new.projeto_id and tipo = new.tipo;
  update public.projeto_documentos set atual = false
  where projeto_id = new.projeto_id and tipo = new.tipo and atual;
  new.atual := true;
  return new;
end $$;
create trigger projeto_documentos_versao before insert on public.projeto_documentos
  for each row execute function private.versionar_documento();

alter table public.projeto_documentos enable row level security;
create policy documentos_select on public.projeto_documentos for select to authenticated
  using ((select private.pode_ver_projeto(projeto_id)));
create policy documentos_insert on public.projeto_documentos for insert to authenticated
  with check ((select private.pode_editar_escopo(projeto_id)) and enviado_por = (select private.membro_atual()));
create policy documentos_update on public.projeto_documentos for update to authenticated
  using ((select private.pode_editar_escopo(projeto_id))) with check ((select private.pode_editar_escopo(projeto_id)));
create policy documentos_delete on public.projeto_documentos for delete to authenticated
  using ((select private.pode_editar_escopo(projeto_id)));
revoke all on public.projeto_documentos from anon;

-- ---------- escopo estruturado (vira a visão visual do diretor) ----------
create table public.escopo_itens (
  id bigint generated always as identity primary key,
  projeto_id bigint not null references public.projetos (id) on delete cascade,
  pai_id bigint references public.escopo_itens (id) on delete cascade,   -- entrega dentro de macroetapa
  tipo text not null default 'entrega' check (tipo in ('macroetapa', 'entrega')),
  titulo text not null,
  descricao text,
  responsavel_id bigint references public.membros (id) on delete set null,
  inicio date,
  prazo date,
  concluido_em date,
  status text not null default 'nao_iniciado'
    check (status in ('nao_iniciado', 'em_andamento', 'concluido', 'atrasado', 'cancelado')),
  peso numeric not null default 1 check (peso > 0),   -- peso no % de avanço
  ordem integer not null default 0,
  documento_id bigint references public.projeto_documentos (id) on delete set null,  -- de qual escopo veio
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index escopo_itens_projeto_idx on public.escopo_itens (projeto_id, ordem);
create index escopo_itens_pai_idx on public.escopo_itens (pai_id);
create index escopo_itens_responsavel_idx on public.escopo_itens (responsavel_id);
create index escopo_itens_documento_idx on public.escopo_itens (documento_id);
create trigger escopo_itens_updated before update on public.escopo_itens
  for each row execute function public.set_updated_at();

alter table public.escopo_itens enable row level security;
create policy escopo_select on public.escopo_itens for select to authenticated
  using ((select private.pode_ver_projeto(projeto_id)));
create policy escopo_write on public.escopo_itens for all to authenticated
  using ((select private.pode_editar_escopo(projeto_id))) with check ((select private.pode_editar_escopo(projeto_id)));
revoke all on public.escopo_itens from anon;

-- ---------- carteira: documento anexado e entregas concluídas ----------
alter table public.projeto_registros drop constraint projeto_registros_tipo_check;
alter table public.projeto_registros add constraint projeto_registros_tipo_check check (tipo in (
  'nota', 'reuniao', 'entrega', 'feedback_cliente', 'risco', 'outro',
  'alteracao', 'equipe', 'avaliacao', 'indicador', 'criacao', 'documento', 'escopo'));

create or replace function private.log_documentos()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform private.registrar(new.projeto_id, 'documento',
    'Documento anexado: ' || new.titulo || ' (' || new.tipo || ' v' || new.versao || ')',
    jsonb_build_object('documento_id', new.id, 'tipo', new.tipo, 'versao', new.versao, 'storage_path', new.storage_path));
  return null;
end $$;
create trigger projeto_documentos_log after insert on public.projeto_documentos
  for each row execute function private.log_documentos();

create or replace function private.log_escopo()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    perform private.registrar(new.projeto_id, 'escopo', 'Escopo: ' || new.tipo || ' "' || new.titulo || '" adicionada',
      jsonb_build_object('item_id', new.id, 'prazo', new.prazo));
  elsif new.status is distinct from old.status or new.prazo is distinct from old.prazo then
    perform private.registrar(new.projeto_id, 'escopo',
      '"' || new.titulo || '": ' ||
      case when new.status is distinct from old.status then old.status || ' → ' || new.status
           else 'prazo ' || coalesce(old.prazo::text, '—') || ' → ' || coalesce(new.prazo::text, '—') end,
      jsonb_build_object('item_id', new.id, 'status', jsonb_build_object('de', old.status, 'para', new.status),
                         'prazo', jsonb_build_object('de', old.prazo, 'para', new.prazo)));
  end if;
  return null;
end $$;
create trigger escopo_itens_log after insert or update on public.escopo_itens
  for each row execute function private.log_escopo();

revoke execute on all functions in schema private from public, anon;
grant execute on all functions in schema private to authenticated;

-- ---------- visão do diretor: tudo do projeto numa linha ----------
create view public.painel_projetos with (security_invoker = true) as
select
  p.id as projeto_id, p.nome, p.status, p.servico, p.inicio, p.termino, p.interno,
  p.total_previsto, p.total_executado,
  (select string_agg(m.nome, ', ') from public.projeto_membros pm join public.membros m on m.id = pm.membro_id
     where pm.projeto_id = p.id and pm.funcao = 'gerente') as gerentes,
  (select string_agg(m.nome, ', ') from public.projeto_membros pm join public.membros m on m.id = pm.membro_id
     where pm.projeto_id = p.id and pm.funcao = 'cs') as cs,
  (select count(*) from public.projeto_membros pm where pm.projeto_id = p.id and pm.funcao = 'consultor') as qtd_consultores,
  -- escopo
  (select d.id from public.projeto_documentos d where d.projeto_id = p.id and d.tipo = 'escopo' and d.atual) as escopo_documento_id,
  (select d.storage_path from public.projeto_documentos d where d.projeto_id = p.id and d.tipo = 'escopo' and d.atual) as escopo_arquivo,
  e.total_itens, e.concluidos, e.atrasados, e.avanco_pct, e.proximo_prazo,
  -- satisfação / indicadores
  c.nps_atual, c.csat_atual, c.ces_atual, p.idp, p.eficiencia_okr, p.eficiencia_por_membro,
  c.total_registros, c.ultimo_registro_em
from public.projetos p
left join public.carteira_resumo c on c.projeto_id = p.id
left join lateral (
  select count(*) filter (where i.tipo = 'entrega') as total_itens,
         count(*) filter (where i.tipo = 'entrega' and i.status = 'concluido') as concluidos,
         count(*) filter (where i.tipo = 'entrega' and (i.status = 'atrasado'
                           or (i.status not in ('concluido', 'cancelado') and i.prazo < current_date))) as atrasados,
         round(100.0 * sum(i.peso) filter (where i.tipo = 'entrega' and i.status = 'concluido')
               / nullif(sum(i.peso) filter (where i.tipo = 'entrega' and i.status <> 'cancelado'), 0), 1) as avanco_pct,
         min(i.prazo) filter (where i.status not in ('concluido', 'cancelado')) as proximo_prazo
  from public.escopo_itens i where i.projeto_id = p.id
) e on true;
revoke all on public.painel_projetos from anon;
