-- Carteira: um registro de conclusão por card do Pipefy (não um por fase final).
delete from public.projeto_registros where origem = 'pipefy';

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

    -- carteira: 1 registro de conclusão por card (1ª vez em fase concluída) + 1 por entrada em "Problema"
    for h in
      select y.x from (
        select x, private.pipefy_status(x->'phase'->>'name', false) st,
               row_number() over (partition by private.pipefy_status(x->'phase'->>'name', false)
                                  order by (x->>'firstTimeIn')::timestamptz) rn
        from jsonb_array_elements(coalesce(c->'phases_history', '[]')) x
        where x->>'firstTimeIn' is not null
      ) y where (y.st = 'concluido' and y.rn = 1) or y.st = 'atrasado'
    loop
      insert into public.projeto_registros (projeto_id, tipo, titulo, descricao, data_referencia, dados, automatico, origem, criado_em)
      values (p_projeto,
              case when private.pipefy_status(h->'phase'->>'name', false) = 'atrasado' then 'risco' else 'entrega' end,
              case when private.pipefy_status(h->'phase'->>'name', false) = 'atrasado'
                   then 'Pipefy · "' || left(v_titulo, 120) || '" entrou em ' || (h->'phase'->>'name')
                   else 'Pipefy · "' || left(v_titulo, 120) || '" concluído (' || (h->'phase'->>'name') || ')' end,
              null, ((h->>'firstTimeIn')::timestamptz)::date,
              jsonb_build_object('pipefy_evento', v_id || ':' || case when private.pipefy_status(h->'phase'->>'name', false) = 'atrasado'
                                                                    then 'problema:' || (h->>'firstTimeIn') else 'concluido' end,
                                 'url', c->>'url'),
              true, 'pipefy', (h->>'firstTimeIn')::timestamptz)
      on conflict ((dados->>'pipefy_evento')) where dados ? 'pipefy_evento' do nothing;
      get diagnostics v_n_evt_tmp = row_count;
      n_evt := n_evt + v_n_evt_tmp;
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

revoke execute on function public.importar_pipefy(bigint, jsonb) from public, anon, authenticated;
grant execute on function public.importar_pipefy(bigint, jsonb) to service_role;
