-- Diretoria/cyber editam a equipe de cada projeto pelo app; a planilha respeita a edição manual:
--   * vínculo criado no app (origem 'app') nunca é removido pelo sync da planilha
--   * vínculo da planilha removido no app vira "exclusão" e não volta no próximo sync

alter table public.projeto_membros add column origem text not null default 'app' check (origem in ('planilha', 'app'));
update public.projeto_membros set origem = 'planilha'
where projeto_id not in (select id from public.projetos where origem = 'app');

create table public.projeto_membros_exclusoes (
  projeto_id bigint not null references public.projetos (id) on delete cascade,
  membro_id bigint not null references public.membros (id) on delete cascade,
  funcao public.funcao_projeto not null,
  excluido_por bigint references public.membros (id) on delete set null,
  excluido_em timestamptz not null default now(),
  primary key (projeto_id, membro_id, funcao)
);
create index projeto_membros_exclusoes_membro_idx on public.projeto_membros_exclusoes (membro_id);
create index projeto_membros_exclusoes_por_idx on public.projeto_membros_exclusoes (excluido_por);
alter table public.projeto_membros_exclusoes enable row level security;
create policy exclusoes_diretor_all on public.projeto_membros_exclusoes for all to authenticated
  using ((select private.eh_diretor())) with check ((select private.eh_diretor()));
revoke all on public.projeto_membros_exclusoes from anon;

-- edição feita por gente (não pelo sync) mantém as exclusões em dia
create or replace function private.equipe_manual()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null then return null; end if;            -- sync/serviço: nada a fazer
  if tg_op = 'DELETE' then
    if old.origem = 'planilha' then
      insert into public.projeto_membros_exclusoes (projeto_id, membro_id, funcao, excluido_por)
      values (old.projeto_id, old.membro_id, old.funcao, (select private.membro_atual()))
      on conflict do nothing;
    end if;
  else
    delete from public.projeto_membros_exclusoes
    where projeto_id = new.projeto_id and membro_id = new.membro_id and funcao = new.funcao;
    -- consultor colocado como gerente/CS passa a ter acesso ao app
    if new.funcao in ('gerente', 'cs') then
      update public.membros set papel = new.funcao::text::public.papel_app
      where id = new.membro_id and papel = 'consultor';
    end if;
  end if;
  return null;
end $$;
create trigger projeto_membros_manual after insert or delete on public.projeto_membros
  for each row execute function private.equipe_manual();
revoke execute on function private.equipe_manual() from public, anon;

create or replace function public.sync_planilha(p_token text, p_payload jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  r jsonb;
  v_membro bigint;
  v_proj bigint;
  v_nome text;
  v_n int;
  v_ids bigint[];
  v_funcs public.funcao_projeto[];
  c_membros int := 0; c_proj int := 0; c_equipe_mud int := 0; c_aval int := 0; c_atu int := 0;
  v_resumo jsonb;
begin
  if p_token is null or p_token <> (select valor from private.config where chave = 'sync_token') then
    raise exception 'token inválido' using errcode = '42501';
  end if;

  -- 1) membros
  for r in select * from jsonb_array_elements(coalesce(p_payload->'membros', '[]'))
  loop
    continue when private.vazio(r->>'nome');
    v_membro := private.resolver_membro(r->>'nome', r->>'cargo');
    update public.membros set cargo = nullif(btrim(r->>'cargo'), '')
      where id = v_membro and nullif(btrim(r->>'cargo'), '') is not null and cargo is distinct from nullif(btrim(r->>'cargo'), '');
    c_membros := c_membros + 1;
  end loop;

  -- 2) atuações internas (diferença)
  for r in select * from jsonb_array_elements(coalesce(p_payload->'alocacoes', '[]'))
  loop
    continue when private.vazio(r->>'nome');
    v_membro := private.resolver_membro(r->>'nome', r->>'cargo');
    delete from public.atuacoes_internas a where a.membro_id = v_membro
      and a.descricao not in (select btrim(x) from jsonb_array_elements_text(coalesce(r->'atuacoes', '[]')) x where not private.vazio(x));
    insert into public.atuacoes_internas (membro_id, descricao)
      select v_membro, btrim(x) from jsonb_array_elements_text(coalesce(r->'atuacoes', '[]')) x
      where not private.vazio(x)
      on conflict do nothing;
    get diagnostics v_n = row_count;
    c_atu := c_atu + v_n;
  end loop;

  -- 3) projetos
  for r in select * from jsonb_array_elements(coalesce(p_payload->'projetos', '[]'))
  loop
    v_nome := regexp_replace(btrim(coalesce(r->>'nome', '')), '\s+', ' ', 'g');
    continue when private.vazio(v_nome);

    insert into public.projetos as p (nome, servico, total_previsto, total_executado, inicio, termino, status,
                                      idp, eficiencia_okr, eficiencia_por_membro, interno, origem, sincronizado_em)
    values (v_nome, nullif(btrim(r->>'servico'), ''), private.num(r->>'total_previsto'), private.num(r->>'total_executado'),
            private.data(r->>'inicio'), private.data(r->>'termino'), nullif(btrim(r->>'status'), ''),
            private.num(r->>'idp'), private.num(r->>'okr'), private.num(r->>'ef_membro'),
            coalesce((r->>'interno')::boolean, false), 'planilha', now())
    on conflict (nome) do update set
      servico = excluded.servico, total_previsto = excluded.total_previsto, total_executado = excluded.total_executado,
      inicio = excluded.inicio, termino = excluded.termino, status = excluded.status, interno = excluded.interno,
      idp = coalesce(p.idp, excluded.idp),
      eficiencia_okr = coalesce(p.eficiencia_okr, excluded.eficiencia_okr),
      eficiencia_por_membro = coalesce(p.eficiencia_por_membro, excluded.eficiencia_por_membro),
      sincronizado_em = now()
    returning id into v_proj;
    c_proj := c_proj + 1;

    -- equipe: resolve nomes uma vez, depois aplica só a diferença
    select coalesce(array_agg(x.mid), '{}'), coalesce(array_agg(x.funcao), '{}') into v_ids, v_funcs
    from (
      select distinct private.resolver_membro(y.nome) as mid, y.funcao
      from (
        select n as nome, 'gerente'::public.funcao_projeto as funcao from private.nomes(r->>'gerentes') n
        union all select n, 'consultor' from private.nomes(r->>'consultores') n
        union all select n, 'de_mentor' from private.nomes(r->>'de_mentor') n
        union all select n, 'orientador' from private.nomes(r->>'orientador') n
        union all select n, 'cs' from private.nomes(r->>'cs') n
      ) y
    ) x where x.mid is not null;

    delete from public.projeto_membros pm
    where pm.projeto_id = v_proj
      and pm.origem = 'planilha'
      and not exists (select 1 from unnest(v_ids, v_funcs) u(mid, funcao) where u.mid = pm.membro_id and u.funcao = pm.funcao);
    get diagnostics v_n = row_count;
    c_equipe_mud := c_equipe_mud + v_n;
    insert into public.projeto_membros (projeto_id, membro_id, funcao, origem)
      select v_proj, u.mid, u.funcao, 'planilha' from unnest(v_ids, v_funcs) u(mid, funcao)
      where not exists (select 1 from public.projeto_membros_exclusoes e
                        where e.projeto_id = v_proj and e.membro_id = u.mid and e.funcao = u.funcao)
      on conflict do nothing;
    get diagnostics v_n = row_count;
    c_equipe_mud := c_equipe_mud + v_n;

    -- avaliações vindas da planilha: só diferença
    with novas as (
      select t.tipo, t.valor
      from (values ('csat'::public.tipo_avaliacao, private.num(r->>'csat')),
                   ('nps',  private.num(r->>'nps')),
                   ('ces',  private.num(r->>'ces'))) t(tipo, valor)
      where t.valor is not null and not (t.tipo = 'ces' and t.valor = 0)
    ), apagadas as (
      delete from public.avaliacoes_cs a
      where a.projeto_id = v_proj and a.origem = 'planilha'
        and not exists (select 1 from novas n where n.tipo = a.tipo and n.valor = a.valor)
      returning 1
    )
    insert into public.avaliacoes_cs (projeto_id, tipo, etapa, valor, origem)
      select v_proj, n.tipo, 'final', n.valor, 'planilha' from novas n
      where not exists (select 1 from public.avaliacoes_cs a
                        where a.projeto_id = v_proj and a.origem = 'planilha' and a.tipo = n.tipo and a.valor = n.valor);
    get diagnostics v_n = row_count;
    c_aval := c_aval + v_n;
  end loop;

  -- 4) promoções de papel
  update public.membros m set papel = 'cs'
  where m.papel = 'consultor' and exists (select 1 from public.projeto_membros pm where pm.membro_id = m.id and pm.funcao = 'cs');
  update public.membros m set papel = 'gerente'
  where m.papel = 'consultor' and exists (select 1 from public.projeto_membros pm where pm.membro_id = m.id and pm.funcao = 'gerente');

  v_resumo := jsonb_build_object('membros_lidos', c_membros, 'projetos', c_proj, 'mudancas_equipe', c_equipe_mud,
                                 'avaliacoes_novas', c_aval, 'atuacoes_novas', c_atu,
                                 'total_membros', (select count(*) from public.membros));
  insert into private.sync_execucoes (resumo) values (v_resumo);
  return v_resumo;
end $$;

revoke execute on function public.sync_planilha(text, jsonb) from public, authenticated;
grant execute on function public.sync_planilha(text, jsonb) to anon;
