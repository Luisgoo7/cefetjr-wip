-- Itens do quadro de requisitos que faltavam:
-- RF10 arquivar · RF06 diretoria limita os perfis · RF04 aba do cliente · health score do CS
-- escopo por link · eficiência de OKR só com CS · registros do diário com nomes legíveis

-- ---------------------------------------------------------------- arquivar
alter table public.projetos
  add column arquivado_em timestamptz,
  add column arquivado_por bigint references public.membros(id) on delete set null;
create index projetos_arquivado_por_idx on public.projetos (arquivado_por);

-- ---------------------------------------------------------------- permissões por perfil
-- A tabela só RESTRINGE: sem linha (ou permitido = true) vale a regra padrão do perfil.
create table public.permissoes_papel (
  papel public.papel_app not null check (papel in ('cyber', 'gerente', 'cs')),
  recurso text not null check (recurso in ('status','projeto','escopo','documentos','okrs','checkin','diario',
                                           'indicadores','medicoes','satisfacao','cliente','equipe','novo_projeto','membros')),
  permitido boolean not null default true,
  atualizado_por bigint references public.membros(id) on delete set null,
  atualizado_em timestamptz not null default now(),
  primary key (papel, recurso)
);
create index permissoes_papel_por_idx on public.permissoes_papel (atualizado_por);
alter table public.permissoes_papel enable row level security;
revoke all on public.permissoes_papel from anon;
create policy permissoes_select on public.permissoes_papel for select to authenticated using (true);
create policy permissoes_insert on public.permissoes_papel for insert to authenticated
  with check ((select private.papel_atual()) = 'diretor');
create policy permissoes_update on public.permissoes_papel for update to authenticated
  using ((select private.papel_atual()) = 'diretor') with check ((select private.papel_atual()) = 'diretor');

create function private.permitido(p_recurso text) returns boolean
language sql stable security definer set search_path = '' as $$
  select not exists (
    select 1 from public.permissoes_papel
    where recurso = p_recurso and not permitido and papel = (select private.papel_atual()))
$$;
revoke all on function private.permitido(text) from public;
grant execute on function private.permitido(text) to authenticated;

-- ---------------------------------------------------------------- aba do cliente
create table public.projeto_cliente (
  projeto_id bigint primary key references public.projetos(id) on delete cascade,
  desafio text, solucao text, depoimento text, depoimento_autor text,
  updated_at timestamptz not null default now()
);
create table public.valor_gerado (
  id bigint generated always as identity primary key,
  projeto_id bigint not null references public.projetos(id) on delete cascade,
  titulo text not null, unidade text,
  antes numeric, depois numeric not null,
  descricao text,
  criado_por bigint references public.membros(id) on delete set null,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index valor_gerado_projeto_idx on public.valor_gerado (projeto_id);
create index valor_gerado_criado_por_idx on public.valor_gerado (criado_por);
create trigger projeto_cliente_updated before update on public.projeto_cliente for each row execute function public.set_updated_at();
create trigger valor_gerado_updated before update on public.valor_gerado for each row execute function public.set_updated_at();
alter table public.projeto_cliente enable row level security;
alter table public.valor_gerado enable row level security;
revoke all on public.projeto_cliente, public.valor_gerado from anon;
create policy cliente_select on public.projeto_cliente for select to authenticated using ((select private.pode_ver_projeto(projeto_id)));
create policy cliente_write on public.projeto_cliente for all to authenticated
  using ((select private.pode_registrar(projeto_id))) with check ((select private.pode_registrar(projeto_id)));
create policy valor_select on public.valor_gerado for select to authenticated using ((select private.pode_ver_projeto(projeto_id)));
create policy valor_write on public.valor_gerado for all to authenticated
  using ((select private.pode_registrar(projeto_id))) with check ((select private.pode_registrar(projeto_id)));

-- ---------------------------------------------------------------- health score (CS)
create table public.health_scores (
  id bigint generated always as identity primary key,
  projeto_id bigint not null references public.projetos(id) on delete cascade,
  nota smallint not null check (nota between 0 and 100),
  motivo text,
  registrado_por bigint references public.membros(id) on delete set null,
  registrado_em timestamptz not null default now()
);
create index health_scores_projeto_idx on public.health_scores (projeto_id, registrado_em desc);
create index health_scores_por_idx on public.health_scores (registrado_por);
alter table public.health_scores enable row level security;
revoke all on public.health_scores from anon;
create policy health_select on public.health_scores for select to authenticated using ((select private.pode_ver_projeto(projeto_id)));
create policy health_insert on public.health_scores for insert to authenticated with check (
  registrado_por = (select private.membro_atual())
  and ((select private.eh_diretor())
       or ((select private.papel_atual()) = 'cs' and projeto_id in (select private.meus_projetos('cs')))));
create policy health_delete on public.health_scores for delete to authenticated
  using ((select private.eh_diretor()) or registrado_por = (select private.membro_atual()));

create function private.log_cliente() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_table_name = 'health_scores' then
    perform private.registrar(new.projeto_id, 'avaliacao', 'Health score: ' || new.nota || '/100',
      jsonb_build_object('nota', new.nota, 'motivo', new.motivo));
  else
    perform private.registrar(new.projeto_id, 'indicador',
      'Valor gerado · ' || new.titulo || ': ' || coalesce(new.antes::text || ' → ', '') || new.depois || coalesce(' ' || new.unidade, ''),
      jsonb_build_object('valor_gerado_id', new.id, 'antes', new.antes, 'depois', new.depois));
  end if;
  return null;
end $$;
create trigger health_scores_log after insert on public.health_scores for each row execute function private.log_cliente();
create trigger valor_gerado_log after insert on public.valor_gerado for each row execute function private.log_cliente();

-- ---------------------------------------------------------------- documento por link
alter table public.projeto_documentos alter column storage_path drop not null;
alter table public.projeto_documentos add column link_url text
  check (link_url is null or link_url ~ '^https://[^\s]+$');
alter table public.projeto_documentos add constraint documento_arquivo_ou_link
  check (num_nonnulls(storage_path, link_url) = 1);

-- ---------------------------------------------------------------- restrições por perfil (somam às políticas atuais)
do $$
declare t record; c text;
begin
  for t in select * from (values
    ('escopo_itens','escopo'), ('projeto_documentos','documentos'), ('okr_objetivos','okrs'), ('okr_krs','okrs'),
    ('okr_checkins','checkin'), ('projeto_registros','diario'), ('indicadores_personalizados','indicadores'),
    ('indicador_medicoes','medicoes'), ('avaliacoes_cs','satisfacao'), ('health_scores','satisfacao'),
    ('projeto_cliente','cliente'), ('valor_gerado','cliente'), ('projeto_membros','equipe'), ('membros','membros')
  ) v(tabela, recurso) loop
    execute format('create policy limite_insert on public.%I as restrictive for insert to authenticated with check ((select private.permitido(%L)))', t.tabela, t.recurso);
    execute format('create policy limite_update on public.%I as restrictive for update to authenticated using ((select private.permitido(%L)))', t.tabela, t.recurso);
    execute format('create policy limite_delete on public.%I as restrictive for delete to authenticated using ((select private.permitido(%L)))', t.tabela, t.recurso);
  end loop;
end $$;
create policy limite_insert on public.projetos as restrictive for insert to authenticated with check ((select private.permitido('novo_projeto')));

-- ---------------------------------------------------------------- regras de coluna em projetos
create function private.regras_projeto() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_papel public.papel_app := (select private.papel_atual());
  v_livres text[] := array['updated_at','sincronizado_em','pipefy_sincronizado_em'];
  v_ind text[] := array['idp','eficiencia_okr','eficiencia_por_membro'];
  v_arq text[] := array['arquivado_em','arquivado_por'];
  v_mud text[];
begin
  if v_papel is null or v_papel = 'diretor' then return new; end if;  -- sync/cron e diretoria
  select coalesce(array_agg(n.key), '{}') into v_mud
  from jsonb_each(to_jsonb(new)) n join jsonb_each(to_jsonb(old)) o using (key)
  where n.value is distinct from o.value and n.key <> all (v_livres);

  if v_mud && v_arq and v_papel <> 'cyber' then
    raise exception 'Só a diretoria arquiva projetos (permission)' using errcode = '42501';
  end if;
  if v_mud && v_ind and v_papel = 'gerente' then
    raise exception 'IDP e eficiência de OKR são registrados pelo CS (permission)' using errcode = '42501';
  end if;
  if v_mud && v_ind and not private.permitido('satisfacao') then
    raise exception 'Seu perfil está sem permissão para os indicadores (permission)' using errcode = '42501';
  end if;
  if 'status' = any (v_mud) and not private.permitido('status') then
    raise exception 'Seu perfil está sem permissão para mudar o status (permission)' using errcode = '42501';
  end if;
  if exists (select 1 from unnest(v_mud) m where m <> 'status' and m <> all (v_ind) and m <> all (v_arq))
     and not private.permitido('projeto') then
    raise exception 'Seu perfil está sem permissão para alterar os dados do projeto (permission)' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger projetos_regras before update on public.projetos for each row execute function private.regras_projeto();

-- ---------------------------------------------------------------- diário com nomes legíveis
create or replace function private.log_projetos() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  diff jsonb; titulo text;
  rotulos jsonb := '{"nome":"nome","servico":"serviço","total_previsto":"total previsto","total_executado":"total executado","inicio":"início","termino":"término","idp":"IDP","eficiencia_okr":"eficiência de OKR","eficiencia_por_membro":"eficiência por membro","interno":"projeto interno","logo_path":"logo","drive_url":"pasta do Drive","pipefy_pipe_id":"pipe do Pipefy"}';
begin
  if tg_op = 'INSERT' then
    perform private.registrar(new.id, 'criacao', 'Projeto cadastrado', to_jsonb(new) - 'created_at' - 'updated_at' - 'sincronizado_em' - 'pipefy_sincronizado_em');
    return new;
  end if;
  select jsonb_object_agg(n.key, jsonb_build_object('de', o.value, 'para', n.value)) into diff
  from jsonb_each(to_jsonb(new) - 'updated_at' - 'sincronizado_em' - 'pipefy_sincronizado_em' - 'arquivado_por') n
  join jsonb_each(to_jsonb(old)) o using (key)
  where n.value is distinct from o.value;
  if diff is null then return new; end if;
  titulo := case
    when diff ? 'arquivado_em' then case when new.arquivado_em is null then 'Projeto desarquivado' else 'Projeto arquivado' end
    when diff ? 'status' then 'Status: ' || coalesce(old.status, '—') || ' → ' || coalesce(new.status, '—')
    else 'Dados alterados: ' || (select string_agg(coalesce(rotulos->>k, k), ', ') from jsonb_object_keys(diff) k) end;
  perform private.registrar(new.id, 'alteracao', titulo, diff);
  return new;
end $$;
update public.projeto_registros
set titulo = replace(replace(replace(titulo, 'drive_url', 'pasta do Drive'), 'logo_path', 'logo'), 'pipefy_pipe_id', 'pipe do Pipefy')
where automatico and titulo like 'Dados alterados:%';

-- ---------------------------------------------------------------- painel: arquivado, health score e 0% em vez de vazio
create or replace view public.painel_projetos with (security_invoker = true) as
select
  p.id as projeto_id, p.nome, p.status, p.servico, p.inicio, p.termino, p.interno,
  p.total_previsto, p.total_executado,
  (select string_agg(m.nome, ', ') from public.projeto_membros pm join public.membros m on m.id = pm.membro_id
     where pm.projeto_id = p.id and pm.funcao = 'gerente') as gerentes,
  (select string_agg(m.nome, ', ') from public.projeto_membros pm join public.membros m on m.id = pm.membro_id
     where pm.projeto_id = p.id and pm.funcao = 'cs') as cs,
  (select count(*) from public.projeto_membros pm where pm.projeto_id = p.id and pm.funcao = 'consultor') as qtd_consultores,
  (select d.id from public.projeto_documentos d where d.projeto_id = p.id and d.tipo = 'escopo' and d.atual) as escopo_documento_id,
  (select d.storage_path from public.projeto_documentos d where d.projeto_id = p.id and d.tipo = 'escopo' and d.atual) as escopo_arquivo,
  e.total_itens, e.concluidos, e.atrasados, e.avanco_pct, e.proximo_prazo,
  c.nps_atual, c.csat_atual, c.ces_atual, p.idp, p.eficiencia_okr, p.eficiencia_por_membro,
  c.total_registros, c.ultimo_registro_em,
  p.logo_path,
  p.arquivado_em,
  (select h.nota from public.health_scores h where h.projeto_id = p.id order by h.registrado_em desc limit 1) as health_atual
from public.projetos p
left join public.carteira_resumo c on c.projeto_id = p.id
left join lateral (
  select count(*) filter (where i.tipo = 'entrega') as total_itens,
         count(*) filter (where i.tipo = 'entrega' and i.status = 'concluido') as concluidos,
         count(*) filter (where i.tipo = 'entrega' and (i.status = 'atrasado'
                           or (i.status not in ('concluido', 'cancelado') and i.prazo < current_date))) as atrasados,
         round(100.0 * coalesce(sum(i.peso) filter (where i.tipo = 'entrega' and i.status = 'concluido'), 0)
               / nullif(sum(i.peso) filter (where i.tipo = 'entrega' and i.status <> 'cancelado'), 0), 1) as avanco_pct,
         min(i.prazo) filter (where i.status not in ('concluido', 'cancelado')) as proximo_prazo
  from public.escopo_itens i where i.projeto_id = p.id
) e on true;
