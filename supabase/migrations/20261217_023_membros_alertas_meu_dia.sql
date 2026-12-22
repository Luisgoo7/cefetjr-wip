-- Gestão de membros, correção de lançamentos, alertas, "Meu dia" e leitura para a equipe.
--   1. Desligar membro: desativa, tira das equipes em andamento (mantém o histórico) e apaga o login
--   2. Membro desligado não volta para equipes (nem pela planilha)
--   3. Quem está na equipe de um projeto (consultor, DE mentor, orientador) vê o projeto, só para leitura
--   4. Corrigir lançamentos: diário (autor por 24h, diretoria sempre), escopo, health score, check-ins
--   5. Alertas dentro do app para gerente, CS e diretoria (com "dispensar por 7 dias")
-- Rodar inteira no SQL Editor do Supabase ANTES de publicar o código desta versão.

-- ================================================================ 1. desligar membro
create or replace function public.desligar_membro(p_membro bigint)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  m public.membros%rowtype;
  v_equipes int;
begin
  if not (select private.eh_diretor()) or not (select private.permitido('membros')) then
    raise exception 'Só a diretoria pode desligar membros (permission)' using errcode = '42501';
  end if;
  select * into m from public.membros where id = p_membro for update;
  if not found then
    raise exception 'Membro não encontrado' using errcode = 'P0002';
  end if;
  if m.id = (select private.membro_atual()) then
    raise exception 'Você não pode desligar a si mesmo (permission)' using errcode = '42501';
  end if;
  if m.papel = 'diretor' and (select private.papel_atual()) <> 'diretor' then
    raise exception 'Só a diretoria pode desligar alguém da diretoria (permission)' using errcode = '42501';
  end if;

  -- sai das equipes dos projetos que ainda não terminaram; os encerrados guardam o histórico.
  -- O trigger equipe_manual grava a exclusão, então a planilha não coloca a pessoa de volta.
  delete from public.projeto_membros pm
  using public.projetos p
  where pm.membro_id = m.id and p.id = pm.projeto_id
    and p.arquivado_em is null
    and coalesce(p.status, '') not in ('Finalizado', 'Fidelizado', 'Cancelado', 'Venda cancelada');
  get diagnostics v_equipes = row_count;

  update public.membros set ativo = false, user_id = null where id = m.id;
  -- apaga a conta de login (as sessões abertas caem junto); registros e autoria ficam no membro
  if m.user_id is not null then
    delete from auth.users where id = m.user_id;
  end if;

  return jsonb_build_object('equipes_removidas', v_equipes, 'login_apagado', m.user_id is not null);
end $$;
revoke execute on function public.desligar_membro(bigint) from public, anon;
grant execute on function public.desligar_membro(bigint) to authenticated;

-- ================================================================ 2. desligado não entra em equipe
create or replace function private.equipe_so_ativos()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.membros where id = new.membro_id and not ativo) then
    if (select auth.uid()) is null then return null; end if;   -- sync da planilha: ignora a linha
    raise exception 'Esta pessoa foi desligada. Reative o cadastro em Membros antes de colocá-la numa equipe.'
      using errcode = '23514';
  end if;
  return new;
end $$;
revoke execute on function private.equipe_so_ativos() from public, anon;
create trigger projeto_membros_so_ativos before insert on public.projeto_membros
  for each row execute function private.equipe_so_ativos();

-- ================================================================ 3. leitura para quem está na equipe
-- Consultor, DE mentor e orientador veem os projetos em que estão: dados, equipe, escopo,
-- documentos de escopo/entrega, logo e OKRs. Contrato, proposta, diário, satisfação, health score
-- e aba do cliente continuam restritos a gerente, CS e diretoria.
create or replace function private.projetos_da_equipe()
returns setof bigint language sql stable security definer set search_path = '' as $$
  select pm.projeto_id
  from public.projeto_membros pm
  join public.membros m on m.id = pm.membro_id
  where m.user_id = (select auth.uid()) and m.ativo
$$;
revoke execute on function private.projetos_da_equipe() from public, anon;
grant execute on function private.projetos_da_equipe() to authenticated;

create policy equipe_le_projetos on public.projetos for select to authenticated
  using (id in (select private.projetos_da_equipe()));
create policy equipe_le_equipe on public.projeto_membros for select to authenticated
  using (projeto_id in (select private.projetos_da_equipe()));
create policy equipe_le_escopo on public.escopo_itens for select to authenticated
  using (projeto_id in (select private.projetos_da_equipe()));
create policy equipe_le_documentos on public.projeto_documentos for select to authenticated
  using (tipo in ('escopo', 'entrega') and projeto_id in (select private.projetos_da_equipe()));
create policy equipe_le_okr_obj on public.okr_objetivos for select to authenticated
  using (projeto_id in (select private.projetos_da_equipe()));
create policy equipe_le_okr_kr on public.okr_krs for select to authenticated
  using (projeto_id in (select private.projetos_da_equipe()));
-- check-ins já seguem os KRs visíveis (okr_ci_select)
-- arquivos: só a logo e os documentos de escopo/entrega
create or replace function private.arquivo_da_equipe(p_nome text)
returns boolean language sql stable security definer set search_path = '' as $$
  select private.projeto_do_caminho(p_nome) in (select private.projetos_da_equipe())
     and (exists (select 1 from public.projetos p where p.logo_path = p_nome)
          or exists (select 1 from public.projeto_documentos d where d.storage_path = p_nome and d.tipo in ('escopo', 'entrega')))
$$;
revoke execute on function private.arquivo_da_equipe(text) from public, anon;
grant execute on function private.arquivo_da_equipe(text) to authenticated;
create policy equipe_le_arquivos on storage.objects for select to authenticated
  using (bucket_id = 'projetos' and (select private.arquivo_da_equipe(name)));

-- ================================================================ 4a. diário: autor corrige por 24h, diretoria sempre
drop policy if exists registros_update on public.projeto_registros;
create policy registros_update on public.projeto_registros for update to authenticated
  using ((select private.eh_diretor())
         or (not automatico and autor_id = (select private.membro_atual()) and criado_em > now() - interval '24 hours'))
  with check ((select private.eh_diretor())
              or (not automatico and autor_id = (select private.membro_atual()) and (select private.pode_registrar(projeto_id))));
drop policy if exists registros_delete on public.projeto_registros;
create policy registros_delete on public.projeto_registros for delete to authenticated
  using ((select private.eh_diretor())
         or (not automatico and autor_id = (select private.membro_atual()) and criado_em > now() - interval '24 hours'));

-- ================================================================ 4b. escopo: registra edição e exclusão no diário
create or replace function private.log_escopo()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_mud text[];
begin
  -- importação (Pipefy, escopos em lote) não escreve no diário item a item
  if coalesce(current_setting('wip.importando', true), '') = '1' then return null; end if;
  if tg_op = 'INSERT' then
    perform private.registrar(new.projeto_id, 'escopo', 'Escopo: ' || new.tipo || ' "' || new.titulo || '" adicionada',
      jsonb_build_object('item_id', new.id, 'prazo', new.prazo));
  elsif tg_op = 'DELETE' then
    -- projeto apagado em cascata: nada a registrar
    if not exists (select 1 from public.projetos where id = old.projeto_id) then return null; end if;
    perform private.registrar(old.projeto_id, 'escopo', 'Escopo: ' || old.tipo || ' "' || old.titulo || '" excluída',
      jsonb_build_object('item_id', old.id, 'acao', 'delete', 'titulo', old.titulo, 'prazo', old.prazo, 'status', old.status));
  elsif new.status is distinct from old.status or new.prazo is distinct from old.prazo then
    perform private.registrar(new.projeto_id, 'escopo',
      '"' || new.titulo || '": ' ||
      case when new.status is distinct from old.status then old.status || ' → ' || new.status
           else 'prazo ' || coalesce(to_char(old.prazo, 'DD/MM/YYYY'), '—') || ' → ' || coalesce(to_char(new.prazo, 'DD/MM/YYYY'), '—') end,
      jsonb_build_object('item_id', new.id, 'status', jsonb_build_object('de', old.status, 'para', new.status),
                         'prazo', jsonb_build_object('de', old.prazo, 'para', new.prazo)));
  else
    v_mud := array_remove(array[
      case when new.titulo is distinct from old.titulo then 'título' end,
      case when new.peso is distinct from old.peso then 'peso' end,
      case when new.pai_id is distinct from old.pai_id then 'macroetapa' end,
      case when new.responsavel_id is distinct from old.responsavel_id then 'responsável' end,
      case when new.descricao is distinct from old.descricao then 'descrição' end], null);
    if cardinality(v_mud) > 0 then
      perform private.registrar(new.projeto_id, 'escopo',
        '"' || new.titulo || '" editada: ' || array_to_string(v_mud, ', '),
        jsonb_build_object('item_id', new.id, 'titulo', jsonb_build_object('de', old.titulo, 'para', new.titulo),
                           'peso', jsonb_build_object('de', old.peso, 'para', new.peso),
                           'pai_id', jsonb_build_object('de', old.pai_id, 'para', new.pai_id),
                           'responsavel_id', jsonb_build_object('de', old.responsavel_id, 'para', new.responsavel_id)));
    end if;
  end if;
  return null;
end $$;
drop trigger if exists escopo_itens_log on public.escopo_itens;
create trigger escopo_itens_log after insert or update or delete on public.escopo_itens
  for each row execute function private.log_escopo();

-- ================================================================ 4c. health score: corrigir nota e motivo
create policy health_update on public.health_scores for update to authenticated
  using ((select private.eh_diretor()) or registrado_por = (select private.membro_atual()))
  with check ((select private.eh_diretor())
              or (registrado_por = (select private.membro_atual())
                  and (select private.papel_atual()) = 'cs' and projeto_id in (select private.meus_projetos('cs'))));

create or replace function private.log_correcoes()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_proj bigint; v_nome text; k record;
begin
  if tg_table_name = 'health_scores' then
    if not exists (select 1 from public.projetos where id = old.projeto_id) then return null; end if;
    perform private.registrar(old.projeto_id, 'avaliacao',
      case when tg_op = 'DELETE' then 'Health score removido (' || old.nota || '/100)'
           else 'Health score corrigido: ' || old.nota || ' → ' || new.nota || '/100' end,
      jsonb_build_object('health_id', old.id, 'acao', lower(tg_op), 'de', old.nota,
                         'para', case when tg_op = 'UPDATE' then new.nota end));
  elsif tg_table_name = 'indicador_medicoes' then
    select projeto_id, nome into v_proj, v_nome from public.indicadores_personalizados where id = old.indicador_id;
    if v_proj is null then return null; end if;
    perform private.registrar(v_proj, 'indicador',
      case when tg_op = 'DELETE' then 'Medição de "' || v_nome || '" removida (' || old.valor || ')'
           else 'Medição de "' || v_nome || '" corrigida: ' || old.valor || ' → ' || new.valor end,
      jsonb_build_object('indicador_id', old.indicador_id, 'acao', lower(tg_op), 'de', old.valor,
                         'para', case when tg_op = 'UPDATE' then new.valor end));
  elsif tg_table_name = 'okr_checkins' then
    -- KR apagado (ou projeto apagado) em cascata: nada a fazer
    select * into k from public.okr_krs where id = old.kr_id;
    if not found then return null; end if;
    -- o valor atual do KR volta para o check-in mais recente que sobrou
    update public.okr_krs
    set valor_atual = (select c.valor from public.okr_checkins c where c.kr_id = old.kr_id
                       order by c.registrado_em desc, c.id desc limit 1)
    where id = old.kr_id;
    perform private.registrar(k.projeto_id, 'indicador',
      'OKR · ' || k.titulo || ': check-in de ' || old.valor || coalesce(' ' || k.unidade, '') || ' removido',
      jsonb_build_object('kr_id', k.id, 'checkin_id', old.id, 'acao', 'delete', 'valor', old.valor));
  end if;
  return null;
end $$;
revoke execute on function private.log_correcoes() from public, anon;

create trigger health_scores_correcao after update of nota or delete on public.health_scores
  for each row execute function private.log_correcoes();
create trigger medicoes_correcao after update of valor or delete on public.indicador_medicoes
  for each row execute function private.log_correcoes();
create trigger okr_checkins_correcao after delete on public.okr_checkins
  for each row execute function private.log_correcoes();

-- ================================================================ 5. alertas dentro do app
create table public.alertas_dispensados (
  membro_id bigint not null references public.membros (id) on delete cascade,
  chave text not null,
  ate date not null default (current_date + 7),
  primary key (membro_id, chave)
);
alter table public.alertas_dispensados enable row level security;
revoke all on public.alertas_dispensados from anon;
create policy alertas_proprios on public.alertas_dispensados for all to authenticated
  using (membro_id = (select private.membro_atual()))
  with check (membro_id = (select private.membro_atual()));

-- Alertas calculados na hora, com o RLS de quem consulta. Só projetos "Em andamento" e não arquivados,
-- em que a pessoa é gerente ou CS (diretoria/cyber: todos).
-- A chave muda quando a situação muda (ex.: mais uma entrega atrasou), e aí o alerta dispensado volta.
create or replace function public.meus_alertas()
returns table (chave text, projeto_id bigint, projeto text, tipo text, gravidade smallint, titulo text, detalhe text, aba text)
language sql stable security invoker set search_path = '' as $$
  with proj as (
    select p.id, p.nome, p.inicio, p.termino, p.created_at
    from public.projetos p
    where p.arquivado_em is null and p.status = 'Em andamento'
      and ((select private.eh_diretor())
           or p.id in (select private.meus_projetos('gerente'))
           or p.id in (select private.meus_projetos('cs')))
  ),
  entregas as (
    select i.* from public.escopo_itens i
    where i.projeto_id in (select id from proj) and i.tipo = 'entrega'
  ),
  atrasadas as (
    select e.projeto_id, count(*) as n,
           string_agg(e.titulo, ' · ' order by e.prazo nulls last) as nomes
    from entregas e
    where e.status not in ('concluido', 'cancelado')
      and (e.status = 'atrasado' or e.prazo < current_date)
    group by e.projeto_id
  ),
  vencendo as (
    select e.projeto_id, count(*) as n, min(e.prazo) as primeiro,
           string_agg(e.titulo || ' (' || to_char(e.prazo, 'DD/MM') || ')', ' · ' order by e.prazo) as nomes
    from entregas e
    where e.status not in ('concluido', 'cancelado', 'atrasado')
      and e.prazo between current_date and current_date + 7
    group by e.projeto_id
  ),
  diario as (
    select p.id as projeto_id,
           (select max(r.criado_em) from public.projeto_registros r where r.projeto_id = p.id and not r.automatico) as ultimo,
           coalesce(p.inicio::timestamptz, p.created_at) as desde
    from proj p
  ),
  health as (
    select h.projeto_id, h.id, h.nota,
           lead(h.nota) over (partition by h.projeto_id order by h.registrado_em desc, h.id desc) as anterior,
           row_number() over (partition by h.projeto_id order by h.registrado_em desc, h.id desc) as rn
    from public.health_scores h
    where h.projeto_id in (select id from proj)
  ),
  krs as (
    select k.*, public.okr_progresso(k.valor_inicial, k.meta, k.valor_atual) as pct,
           coalesce((select max(c.registrado_em) from public.okr_checkins c where c.kr_id = k.id), k.created_at) as ultimo_checkin
    from public.okr_krs k
    where k.projeto_id in (select id from proj)
  ),
  alertas (chave, projeto_id, tipo, gravidade, titulo, detalhe, aba) as (
    select 'atrasadas:' || a.projeto_id || ':' || a.n, a.projeto_id, 'entrega_atrasada', 3::smallint,
           a.n || case when a.n = 1 then ' entrega atrasada' else ' entregas atrasadas' end, a.nomes, 'geral'
    from atrasadas a
    union all
    select 'termino:' || p.id || ':' || p.termino, p.id, 'prazo_projeto', 3::smallint,
           'O prazo final do projeto passou (' || to_char(p.termino, 'DD/MM/YYYY') || ')',
           'Atualize o término na ficha ou mude o status do projeto.', 'ficha'
    from proj p where p.termino < current_date
    union all
    select 'health:' || h.projeto_id || ':' || h.id, h.projeto_id, 'health',
           case when h.nota < 40 then 3 else 2 end::smallint,
           case when h.nota < 40 then 'Health score crítico: ' || h.nota || '/100'
                else 'Health score caiu de ' || h.anterior || ' para ' || h.nota end,
           'Combine com o CS uma ação com o cliente.', 'registro'
    from health h where h.rn = 1 and (h.nota < 40 or h.anterior - h.nota >= 15)
    union all
    select 'vencendo:' || v.projeto_id || ':' || v.n || ':' || v.primeiro, v.projeto_id, 'entrega_vencendo', 2::smallint,
           v.n || case when v.n = 1 then ' entrega vence' else ' entregas vencem' end || ' nos próximos 7 dias', v.nomes, 'geral'
    from vencendo v
    union all
    select 'diario:' || d.projeto_id || ':' || coalesce(d.ultimo::date::text, 'nunca'), d.projeto_id, 'diario_parado', 2::smallint,
           case when d.ultimo is null then 'Nenhum registro no diário ainda'
                else 'Diário sem registro há ' || (current_date - d.ultimo::date) || ' dias' end,
           'Registre reuniões, entregas e riscos para manter o histórico do projeto.', 'diario'
    from diario d
    where coalesce(d.ultimo, d.desde) < now() - interval '14 days'
    union all
    select 'kr_vencido:' || k.projeto_id || ':' || count(*), k.projeto_id, 'kr_vencido', 2::smallint,
           count(*) || case when count(*) = 1 then ' resultado-chave passou do prazo' else ' resultados-chave passaram do prazo' end,
           string_agg(k.titulo, ' · '), 'okrs'
    from krs k where k.prazo < current_date and k.pct < 100
    group by k.projeto_id
    union all
    select 'checkin:' || k.projeto_id || ':' || count(*), k.projeto_id, 'checkin_pendente', 1::smallint,
           count(*) || case when count(*) = 1 then ' KR sem check-in há mais de 14 dias' else ' KRs sem check-in há mais de 14 dias' end,
           string_agg(k.titulo, ' · '), 'okrs'
    from krs k where k.pct < 100 and k.ultimo_checkin < now() - interval '14 days'
    group by k.projeto_id
    union all
    select 'sem_escopo:' || p.id, p.id, 'sem_escopo', 1::smallint,
           'Escopo sem entregas cadastradas', 'Estruture as macroetapas e entregas na visão geral.', 'geral'
    from proj p where not exists (select 1 from entregas e where e.projeto_id = p.id)
  )
  select a.chave, a.projeto_id, p.nome, a.tipo, a.gravidade, a.titulo, a.detalhe, a.aba
  from alertas a
  join proj p on p.id = a.projeto_id
  where not exists (select 1 from public.alertas_dispensados d
                    where d.membro_id = (select private.membro_atual()) and d.chave = a.chave and d.ate >= current_date)
  order by a.gravidade desc, p.nome, a.tipo
$$;
revoke execute on function public.meus_alertas() from public, anon;
grant execute on function public.meus_alertas() to authenticated;
