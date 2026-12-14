-- Importação dos cards do Pipefy (cada projeto tem um pipe "[PJT] <nome>").
--   fase "Sucesso do Projeto"/"OKRs"/"Objetivo"/"KPIs"  → objetivo em OKRs
--   fase "Bases do Projeto"/"Áreas Mapeadas"/"Rotinas"  → macroetapa do escopo
--   demais cards (tarefas)                              → entregas do escopo, status pela fase
--   histórico de fases (concluído/validado/problema)    → carteira do projeto, com a data real
-- O Pipefy é dono desses itens: são atualizados a cada sincronização e removidos se o card sumir.

alter table public.escopo_itens add column pipefy_card_id text unique, add column pipefy_url text,
  add column origem text not null default 'app' check (origem in ('app', 'pipefy'));
alter table public.okr_objetivos add column pipefy_card_id text unique, add column pipefy_url text;
alter table public.projetos add column pipefy_sincronizado_em timestamptz;

alter table public.projeto_registros drop constraint projeto_registros_origem_check;
alter table public.projeto_registros add constraint projeto_registros_origem_check check (origem in ('app', 'planilha', 'pipefy'));
create unique index projeto_registros_pipefy_evento_idx on public.projeto_registros ((dados->>'pipefy_evento'))
  where dados ? 'pipefy_evento';

-- importação silenciosa: não registra "item adicionado" para cada card
create or replace function private.log_escopo()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(current_setting('wip.importando', true), '') = '1' then return null; end if;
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

-- membro pelo nome, sem criar ninguém
create or replace function private.buscar_membro(p_nome text)
returns bigint language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select id from public.membros where private.norm(nome) = private.norm(p_nome) limit 1),
    (select membro_id from public.membro_apelidos where apelido = private.norm(p_nome) limit 1),
    (select min(m.id) from public.membros m
      where split_part(private.norm(m.nome), ' ', 1) = split_part(private.norm(p_nome), ' ', 1)
        and string_to_array(private.norm(m.nome), ' ') @> string_to_array(private.norm(p_nome), ' ')
      having count(*) = 1))
$$;

-- classe da fase do Pipefy
create or replace function private.pipefy_classe(p_fase text)
returns text language sql immutable set search_path = '' as $$
  select case
    when f ~ '(sucesso|okr|objetivo|kpi)' and f !~ 'batid' then 'objetivo'
    when f ~ '(bases do projeto|areas mapeadas|rotina)' then 'macroetapa'
    else 'entrega' end
  from (select private.norm(p_fase) f) x
$$;

-- status do escopo a partir da fase
create or replace function private.pipefy_status(p_fase text, p_done boolean)
returns text language sql immutable set search_path = '' as $$
  select case
    when f ~ 'cancel' then 'cancelado'
    when coalesce(p_done, false) or f ~ '(conclu|finaliz|validad|feito|sprints passadas|one page|batid|entregue)' then 'concluido'
    when f ~ 'problema' then 'atrasado'
    when f ~ '(andamento|ajuste|corre|revis|edic|valida|reajuste)' then 'em_andamento'
    else 'nao_iniciado' end
  from (select private.norm(p_fase) f) x
$$;

create or replace function public.importar_pipefy(p_projeto bigint, p_cards jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  c jsonb; h jsonb;
  v_fase text; v_classe text; v_status text; v_prazo date; v_resp bigint; v_titulo text; v_id text;
  n_obj int := 0; n_mac int := 0; n_ent int := 0; n_evt int := 0; n_rem int := 0;
  v_ids text[] := '{}';
  v_n_evt_tmp int;
begin
  perform set_config('wip.importando', '1', true);

  for c in select * from jsonb_array_elements(p_cards) loop
    v_id := c->>'id';
    v_titulo := btrim(coalesce(c->>'title', ''));
    v_fase := c->'current_phase'->>'name';
    continue when v_titulo = '' or private.norm(v_titulo) in ('rascunho', 'card de exemplo', 'exemplo');
    v_ids := v_ids || v_id;
    v_classe := private.pipefy_classe(v_fase);

    if v_classe = 'objetivo' then
      insert into public.okr_objetivos (projeto_id, titulo, periodo, ordem, pipefy_card_id, pipefy_url)
      values (p_projeto, left(btrim(v_titulo, '“”" '), 300), 'Pipefy', 0, v_id, c->>'url')
      on conflict (pipefy_card_id) do update set titulo = excluded.titulo, pipefy_url = excluded.pipefy_url;
      n_obj := n_obj + 1;
      continue;
    end if;

    v_status := private.pipefy_status(v_fase, (c->'current_phase'->>'done')::boolean);
    v_prazo := coalesce(
      left(nullif(c->>'due_date', ''), 10)::date,
      (select case when f->>'value' ~ '^\d{4}-\d{2}-\d{2}' then left(f->>'value', 10)::date
                   when f->>'value' ~ '^\d{2}/\d{2}/\d{4}' then to_date(left(f->>'value', 10), 'DD/MM/YYYY') end
       from jsonb_array_elements(c->'fields') f
       where private.norm(f->>'name') ~ '(prazo|vencimento|data de entrega)' limit 1));
    v_resp := (select private.buscar_membro(a->>'name') from jsonb_array_elements(c->'assignees') a
               where private.buscar_membro(a->>'name') is not null limit 1);

    insert into public.escopo_itens (projeto_id, tipo, titulo, status, prazo, responsavel_id, concluido_em,
                                     origem, pipefy_card_id, pipefy_url, descricao, ordem)
    values (p_projeto, case when v_classe = 'macroetapa' then 'macroetapa' else 'entrega' end, left(v_titulo, 300), v_status, v_prazo, v_resp,
            case when v_status = 'concluido' then coalesce((c->>'finished_at')::date,
                 (select max((h2->>'firstTimeIn')::timestamptz)::date from jsonb_array_elements(c->'phases_history') h2
                  where private.pipefy_status(h2->'phase'->>'name', false) = 'concluido')) end,
            'pipefy', v_id, c->>'url', 'Fase no Pipefy: ' || v_fase, extract(epoch from (c->>'created_at')::timestamptz)::int % 1000000)
    on conflict (pipefy_card_id) do update set
      tipo = excluded.tipo, titulo = excluded.titulo, status = excluded.status, prazo = excluded.prazo,
      responsavel_id = excluded.responsavel_id, concluido_em = excluded.concluido_em,
      pipefy_url = excluded.pipefy_url, descricao = excluded.descricao;
    if v_classe = 'macroetapa' then n_mac := n_mac + 1; else n_ent := n_ent + 1; end if;

    -- eventos do histórico → carteira (uma vez só por card+fase)
    for h in select * from jsonb_array_elements(coalesce(c->'phases_history', '[]')) loop
      continue when h->>'firstTimeIn' is null;
      if private.pipefy_status(h->'phase'->>'name', false) in ('concluido', 'atrasado') then
        insert into public.projeto_registros (projeto_id, tipo, titulo, descricao, data_referencia, dados, automatico, origem, criado_em)
        values (p_projeto,
                case when private.pipefy_status(h->'phase'->>'name', false) = 'atrasado' then 'risco' else 'entrega' end,
                'Pipefy · "' || left(v_titulo, 120) || '" → ' || (h->'phase'->>'name'),
                null, ((h->>'firstTimeIn')::timestamptz)::date,
                jsonb_build_object('pipefy_evento', v_id || ':' || (h->'phase'->>'name'), 'url', c->>'url'),
                true, 'pipefy', (h->>'firstTimeIn')::timestamptz)
        on conflict ((dados->>'pipefy_evento')) where dados ? 'pipefy_evento' do nothing;
        get diagnostics v_n_evt_tmp = row_count;
        n_evt := n_evt + v_n_evt_tmp;
      end if;
    end loop;
  end loop;

  -- cards que sumiram do Pipefy
  delete from public.escopo_itens where projeto_id = p_projeto and origem = 'pipefy' and not (pipefy_card_id = any (v_ids));
  get diagnostics n_rem = row_count;
  delete from public.okr_objetivos o where o.projeto_id = p_projeto and o.pipefy_card_id is not null and not (o.pipefy_card_id = any (v_ids))
    and not exists (select 1 from public.okr_krs k where k.objetivo_id = o.id);

  update public.projetos set pipefy_sincronizado_em = now() where id = p_projeto;
  perform set_config('wip.importando', '', true);
  return jsonb_build_object('projeto', p_projeto, 'objetivos', n_obj, 'macroetapas', n_mac, 'entregas', n_ent,
                            'eventos_carteira', n_evt, 'removidos', n_rem);
end $$;

-- sincronização não gera "Dados alterados" na carteira
create or replace function private.log_projetos()
returns trigger language plpgsql security definer set search_path = '' as $$
declare diff jsonb; titulo text;
begin
  if tg_op = 'INSERT' then
    perform private.registrar(new.id, 'criacao', 'Projeto cadastrado', to_jsonb(new) - 'created_at' - 'updated_at' - 'sincronizado_em' - 'pipefy_sincronizado_em');
    return new;
  end if;
  select jsonb_object_agg(n.key, jsonb_build_object('de', o.value, 'para', n.value)) into diff
  from jsonb_each(to_jsonb(new) - 'updated_at' - 'sincronizado_em' - 'pipefy_sincronizado_em') n
  join jsonb_each(to_jsonb(old)) o using (key)
  where n.value is distinct from o.value;
  if diff is null then return new; end if;
  titulo := case when diff ? 'status'
                 then 'Status: ' || coalesce(old.status, '—') || ' → ' || coalesce(new.status, '—')
                 else 'Dados alterados: ' || (select string_agg(k, ', ') from jsonb_object_keys(diff) k) end;
  perform private.registrar(new.id, 'alteracao', titulo, diff);
  return new;
end $$;

revoke execute on function public.importar_pipefy(bigint, jsonb) from public, anon, authenticated;
grant execute on function public.importar_pipefy(bigint, jsonb) to service_role;
revoke execute on all functions in schema private from public, anon;
grant execute on all functions in schema private to authenticated;
