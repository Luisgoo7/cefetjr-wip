-- Carteira do projeto: linha do tempo com TODOS os registros de cada projeto.
--   automáticos: alteração de dados/status, equipe (entrou/saiu), avaliações CS, medições de indicador
--   manuais: nota, reunião, entrega, feedback do cliente, risco, outro

create table public.projeto_registros (
  id bigint generated always as identity primary key,
  projeto_id bigint not null references public.projetos (id) on delete cascade,
  tipo text not null check (tipo in (
    'nota', 'reuniao', 'entrega', 'feedback_cliente', 'risco', 'outro',          -- manuais
    'alteracao', 'equipe', 'avaliacao', 'indicador', 'criacao'                   -- automáticos
  )),
  titulo text not null,
  descricao text,
  data_referencia date not null default current_date,
  anexo_url text,
  dados jsonb,                                   -- detalhes (diff, valores) dos automáticos
  automatico boolean not null default false,
  origem text not null default 'app' check (origem in ('app', 'planilha')),
  autor_id bigint references public.membros (id) on delete set null,
  criado_em timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index projeto_registros_projeto_idx on public.projeto_registros (projeto_id, criado_em desc);
create index projeto_registros_autor_idx on public.projeto_registros (autor_id);
create trigger projeto_registros_updated before update on public.projeto_registros
  for each row execute function public.set_updated_at();

-- quem pode escrever na carteira: diretor/cyber, gerente do projeto, CS do projeto
create or replace function private.pode_registrar(p_projeto bigint)
returns boolean language sql stable security definer set search_path = '' as $$
  select (select private.eh_diretor())
      or p_projeto in (select private.meus_projetos('gerente'))
      or p_projeto in (select private.meus_projetos('cs'))
$$;

alter table public.projeto_registros enable row level security;
create policy registros_select on public.projeto_registros for select to authenticated
  using ((select private.eh_diretor()) or projeto_id in (select private.meus_projetos('gerente'))
         or projeto_id in (select private.meus_projetos('cs')));
create policy registros_insert on public.projeto_registros for insert to authenticated
  with check (not automatico and origem = 'app' and autor_id = (select private.membro_atual())
              and (select private.pode_registrar(projeto_id)));
create policy registros_update on public.projeto_registros for update to authenticated
  using ((select private.eh_diretor()) or (not automatico and autor_id = (select private.membro_atual())))
  with check ((select private.eh_diretor()) or (not automatico and autor_id = (select private.membro_atual())));
create policy registros_delete on public.projeto_registros for delete to authenticated
  using ((select private.eh_diretor()) or (not automatico and autor_id = (select private.membro_atual())));
revoke all on public.projeto_registros from anon;

-- ---------- registro automático ----------
create or replace function private.registrar(p_projeto bigint, p_tipo text, p_titulo text, p_dados jsonb)
returns void language sql security definer set search_path = '' as $$
  insert into public.projeto_registros (projeto_id, tipo, titulo, dados, automatico, origem, autor_id)
  values (p_projeto, p_tipo, p_titulo, p_dados, true,
          case when (select auth.uid()) is null then 'planilha' else 'app' end,
          (select private.membro_atual()))
$$;

-- projetos: criação e alterações de campos de negócio
create or replace function private.log_projetos()
returns trigger language plpgsql security definer set search_path = '' as $$
declare diff jsonb; titulo text;
begin
  if tg_op = 'INSERT' then
    perform private.registrar(new.id, 'criacao', 'Projeto cadastrado', to_jsonb(new) - 'created_at' - 'updated_at' - 'sincronizado_em');
    return new;
  end if;
  select jsonb_object_agg(n.key, jsonb_build_object('de', o.value, 'para', n.value)) into diff
  from jsonb_each(to_jsonb(new) - 'updated_at' - 'sincronizado_em') n
  join jsonb_each(to_jsonb(old)) o using (key)
  where n.value is distinct from o.value;
  if diff is null then return new; end if;
  titulo := case when diff ? 'status'
                 then 'Status: ' || coalesce(old.status, '—') || ' → ' || coalesce(new.status, '—')
                 else 'Dados alterados: ' || (select string_agg(k, ', ') from jsonb_object_keys(diff) k) end;
  perform private.registrar(new.id, 'alteracao', titulo, diff);
  return new;
end $$;
create trigger projetos_log after insert or update on public.projetos
  for each row execute function private.log_projetos();

-- equipe
create or replace function private.log_equipe()
returns trigger language plpgsql security definer set search_path = '' as $$
declare r record; v_nome text;
begin
  if tg_op = 'DELETE' then r := old; else r := new; end if;
  -- projeto apagado em cascata: nada a registrar
  if not exists (select 1 from public.projetos where id = r.projeto_id) then return null; end if;
  select nome into v_nome from public.membros where id = r.membro_id;
  perform private.registrar(r.projeto_id, 'equipe',
    case when tg_op = 'DELETE' then 'Saiu da equipe: ' else 'Entrou na equipe: ' end || coalesce(v_nome, '?') || ' (' || r.funcao || ')',
    jsonb_build_object('membro_id', r.membro_id, 'funcao', r.funcao, 'acao', lower(tg_op)));
  return null;
end $$;
create trigger projeto_membros_log after insert or delete on public.projeto_membros
  for each row execute function private.log_equipe();

-- avaliações CS
create or replace function private.log_avaliacoes()
returns trigger language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  if tg_op = 'DELETE' then r := old; else r := new; end if;
  if not exists (select 1 from public.projetos where id = r.projeto_id) then return null; end if;
  perform private.registrar(r.projeto_id, 'avaliacao',
    upper(r.tipo::text) || ' ' || r.etapa || ': ' ||
      case tg_op when 'INSERT' then 'registrado ' || r.valor
                 when 'UPDATE' then old.valor || ' → ' || new.valor
                 else 'removido (' || r.valor || ')' end,
    jsonb_build_object('avaliacao_id', r.id, 'tipo', r.tipo, 'etapa', r.etapa, 'valor', r.valor, 'acao', lower(tg_op)));
  return null;
end $$;
create trigger avaliacoes_log after insert or update of valor or delete on public.avaliacoes_cs
  for each row execute function private.log_avaliacoes();

-- medições de indicadores personalizados (só os ligados a projeto)
create or replace function private.log_medicoes()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_proj bigint; v_nome text;
begin
  select projeto_id, nome into v_proj, v_nome from public.indicadores_personalizados where id = new.indicador_id;
  if v_proj is null then return null; end if;
  perform private.registrar(v_proj, 'indicador', 'Medição de "' || v_nome || '": ' || new.valor,
    jsonb_build_object('indicador_id', new.indicador_id, 'valor', new.valor, 'referencia', new.referencia));
  return null;
end $$;
create trigger medicoes_log after insert on public.indicador_medicoes
  for each row execute function private.log_medicoes();

revoke execute on all functions in schema private from public, anon;
grant execute on all functions in schema private to authenticated;

-- carteira já nasce com o histórico do que foi importado
insert into public.projeto_registros (projeto_id, tipo, titulo, dados, automatico, origem)
select p.id, 'criacao', 'Projeto importado da planilha WIP',
       jsonb_build_object('status', p.status, 'servico', p.servico, 'inicio', p.inicio, 'termino', p.termino,
                          'equipe', (select jsonb_agg(jsonb_build_object('membro', m.nome, 'funcao', pm.funcao))
                                     from public.projeto_membros pm join public.membros m on m.id = pm.membro_id
                                     where pm.projeto_id = p.id)),
       true, 'planilha'
from public.projetos p;

-- resumo da carteira (respeita o RLS de quem consulta)
create view public.carteira_resumo with (security_invoker = true) as
select p.id as projeto_id, p.nome, p.status, p.servico, p.inicio, p.termino, p.interno,
       (select a.valor from public.avaliacoes_cs a where a.projeto_id = p.id and a.tipo = 'nps'  order by a.registrado_em desc limit 1) as nps_atual,
       (select a.valor from public.avaliacoes_cs a where a.projeto_id = p.id and a.tipo = 'csat' order by a.registrado_em desc limit 1) as csat_atual,
       (select a.valor from public.avaliacoes_cs a where a.projeto_id = p.id and a.tipo = 'ces'  order by a.registrado_em desc limit 1) as ces_atual,
       p.idp, p.eficiencia_okr, p.eficiencia_por_membro,
       (select count(*) from public.projeto_registros r where r.projeto_id = p.id) as total_registros,
       (select max(r.criado_em) from public.projeto_registros r where r.projeto_id = p.id) as ultimo_registro_em
from public.projetos p;
revoke all on public.carteira_resumo from anon;
