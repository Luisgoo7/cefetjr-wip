-- Sync Planilha -> Supabase
-- public.sync_planilha(token, payload) recebe as abas cruas (strings) e faz a limpeza aqui dentro:
--   * casa nomes variantes ("Luis Castro" -> "Luís Felipe Barbosa Castro") e guarda apelidos
--   * planilha é dona de: cadastro do projeto, equipe, membros/cargos, atuações internas
--   * app é dono de: avaliações origem='app', indicadores personalizados, IDP/OKR já preenchidos no app
-- Chamado pelo Apps Script (e pela importação inicial) com a chave publishable + token secreto.

create extension if not exists unaccent with schema extensions;

create table private.config (chave text primary key, valor text not null);
insert into private.config values ('sync_token', encode(extensions.gen_random_bytes(24), 'hex'));

create table private.sync_execucoes (
  id bigint generated always as identity primary key,
  executado_em timestamptz not null default now(),
  resumo jsonb
);

create table public.membro_apelidos (
  apelido text primary key,          -- já normalizado
  membro_id bigint not null references public.membros (id) on delete cascade
);
create index membro_apelidos_membro_idx on public.membro_apelidos (membro_id);
alter table public.membro_apelidos enable row level security;
create policy apelidos_select on public.membro_apelidos for select to authenticated using (true);
create policy apelidos_diretor_all on public.membro_apelidos for all to authenticated
  using ((select private.eh_diretor())) with check ((select private.eh_diretor()));
revoke all on public.membro_apelidos from anon;

-- ---------- helpers de limpeza ----------
create or replace function private.norm(t text)
returns text language sql immutable set search_path = '' as $$
  select nullif(lower(extensions.unaccent('extensions.unaccent'::regdictionary,
                regexp_replace(btrim(coalesce(t, '')), '\s+', ' ', 'g'))), '')
$$;

create or replace function private.vazio(t text)
returns boolean language sql immutable set search_path = '' as $$
  select t is null or btrim(t) in ('', '-', '--', '---') or t like '#%'
$$;

create or replace function private.num(t text)
returns numeric language plpgsql immutable set search_path = '' as $$
declare s text;
begin
  if private.vazio(t) then return null; end if;
  s := replace(replace(btrim(t), '%', ''), ' ', '');
  if s ~ ',' then s := replace(replace(s, '.', ''), ',', '.'); end if;
  return s::numeric;
exception when others then return null;
end $$;

create or replace function private.data(t text)
returns date language plpgsql immutable set search_path = '' as $$
begin
  if private.vazio(t) then return null; end if;
  if btrim(t) ~ '^\d{1,2}/\d{1,2}/\d{2}$' then return to_date(btrim(t), 'DD/MM/YY'); end if;
  if btrim(t) ~ '^\d{1,2}/\d{1,2}/\d{4}$' then return to_date(btrim(t), 'DD/MM/YYYY'); end if;
  return null;
exception when others then return null;
end $$;

-- divide "A + B, C" em nomes
create or replace function private.nomes(t text)
returns setof text language sql immutable set search_path = '' as $$
  select btrim(x) from regexp_split_to_table(coalesce(t, ''), '\s*[+,;/]\s*') x
  where not private.vazio(x)
$$;

-- acha (ou cria) o membro de um nome, tolerando variações
create or replace function private.resolver_membro(p_nome text, p_cargo text default null)
returns bigint language plpgsql set search_path = '' as $$
declare
  n text := private.norm(p_nome);
  toks text[];
  v_id bigint;
  v_qtd int;
begin
  if n is null or private.vazio(p_nome) then return null; end if;

  select id into v_id from public.membros where private.norm(nome) = n;
  if found then return v_id; end if;
  select membro_id into v_id from public.membro_apelidos where apelido = n;
  if found then return v_id; end if;

  -- nome curto contido em um nome completo (primeiro nome igual + demais palavras presentes), se único
  toks := string_to_array(n, ' ');
  select count(*), min(m.id) into v_qtd, v_id
  from public.membros m
  where split_part(private.norm(m.nome), ' ', 1) = toks[1]
    and string_to_array(private.norm(m.nome), ' ') @> toks
    and private.norm(m.nome) <> n;
  if v_qtd = 1 then
    insert into public.membro_apelidos values (n, v_id) on conflict do nothing;
    return v_id;
  end if;

  insert into public.membros (nome, cargo, papel)
  values (regexp_replace(btrim(p_nome), '\s+', ' ', 'g'), nullif(btrim(p_cargo), ''),
          case btrim(coalesce(p_cargo, ''))
            when 'Diretoria Executiva' then 'diretor'::public.papel_app
            when 'Gerente' then 'gerente'::public.papel_app
            else 'consultor'::public.papel_app end)
  returning id into v_id;
  return v_id;
end $$;

-- ---------- sync ----------
create or replace function public.sync_planilha(p_token text, p_payload jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  r jsonb;
  v_membro bigint;
  v_proj bigint;
  v_nome text;
  c_membros int := 0; c_proj int := 0; c_equipe int := 0; c_aval int := 0; c_atu int := 0;
  v_resumo jsonb;
begin
  if p_token is null or p_token <> (select valor from private.config where chave = 'sync_token') then
    raise exception 'token inválido' using errcode = '42501';
  end if;

  -- 1) membros (aba A Alocar): nomes completos primeiro, pra casar variações depois
  for r in select * from jsonb_array_elements(coalesce(p_payload->'membros', '[]'))
  loop
    continue when private.vazio(r->>'nome');
    v_membro := private.resolver_membro(r->>'nome', r->>'cargo');
    update public.membros set cargo = coalesce(nullif(btrim(r->>'cargo'), ''), cargo) where id = v_membro;
    c_membros := c_membros + 1;
  end loop;

  -- 2) alocações: atuações internas
  for r in select * from jsonb_array_elements(coalesce(p_payload->'alocacoes', '[]'))
  loop
    continue when private.vazio(r->>'nome');
    v_membro := private.resolver_membro(r->>'nome', r->>'cargo');
    delete from public.atuacoes_internas where membro_id = v_membro;
    insert into public.atuacoes_internas (membro_id, descricao)
      select v_membro, btrim(a) from jsonb_array_elements_text(coalesce(r->'atuacoes', '[]')) a
      where not private.vazio(a)
      on conflict do nothing;
    get diagnostics v_proj = row_count;
    c_atu := c_atu + v_proj;
  end loop;

  -- 3) projetos + equipe + avaliações vindas da planilha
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
      -- indicadores: valor do app ganha; planilha só preenche o que está vazio
      idp = coalesce(p.idp, excluded.idp),
      eficiencia_okr = coalesce(p.eficiencia_okr, excluded.eficiencia_okr),
      eficiencia_por_membro = coalesce(p.eficiencia_por_membro, excluded.eficiencia_por_membro),
      sincronizado_em = now()
    returning id into v_proj;
    c_proj := c_proj + 1;

    delete from public.projeto_membros where projeto_id = v_proj;
    insert into public.projeto_membros (projeto_id, membro_id, funcao)
      select v_proj, private.resolver_membro(x.nome), x.funcao
      from (
        select n as nome, 'gerente'::public.funcao_projeto as funcao from private.nomes(r->>'gerentes') n
        union all select n, 'consultor' from private.nomes(r->>'consultores') n
        union all select n, 'de_mentor' from private.nomes(r->>'de_mentor') n
        union all select n, 'orientador' from private.nomes(r->>'orientador') n
        union all select n, 'cs' from private.nomes(r->>'cs') n
      ) x
      on conflict do nothing;
    c_equipe := c_equipe + (select count(*) from public.projeto_membros where projeto_id = v_proj);

    delete from public.avaliacoes_cs where projeto_id = v_proj and origem = 'planilha';
    insert into public.avaliacoes_cs (projeto_id, tipo, etapa, valor, origem)
      select v_proj, t.tipo, 'final', t.valor, 'planilha'
      from (values ('csat'::public.tipo_avaliacao, private.num(r->>'csat')),
                   ('nps',  private.num(r->>'nps')),
                   ('ces',  private.num(r->>'ces'))) t(tipo, valor)
      where t.valor is not null and not (t.tipo = 'ces' and t.valor = 0);
    get diagnostics v_membro = row_count;
    c_aval := c_aval + v_membro;
  end loop;

  -- 4) promoções de papel (só a partir de consultor; não desfaz ajuste manual)
  update public.membros m set papel = 'cs'
  where m.papel = 'consultor' and exists (select 1 from public.projeto_membros pm where pm.membro_id = m.id and pm.funcao = 'cs');
  update public.membros m set papel = 'gerente'
  where m.papel = 'consultor' and exists (select 1 from public.projeto_membros pm where pm.membro_id = m.id and pm.funcao = 'gerente');

  v_resumo := jsonb_build_object('membros_lidos', c_membros, 'projetos', c_proj, 'vinculos_equipe', c_equipe,
                                 'avaliacoes_planilha', c_aval, 'atuacoes_internas', c_atu, 'total_membros', (select count(*) from public.membros));
  insert into private.sync_execucoes (resumo) values (v_resumo);
  return v_resumo;
end $$;

revoke execute on function public.sync_planilha(text, jsonb) from public;
grant execute on function public.sync_planilha(text, jsonb) to anon, authenticated;
revoke execute on all functions in schema private from public, anon;
grant execute on all functions in schema private to authenticated;
