-- Logo do cliente por projeto (vira a imagem do card no painel). Gerente do projeto / diretoria enviam.
alter table public.projetos add column logo_path text;   -- caminho no bucket "projetos": <id>/logo-...

update storage.buckets set allowed_mime_types = array[
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'image/png', 'image/jpeg', 'image/webp'
] where id = 'projetos';

-- CS não troca logo nem vínculo do Pipefy (só indicadores)
create or replace function private.cs_so_indicadores()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (select private.papel_atual()) = 'cs' and (
       new.nome, new.servico, new.total_previsto, new.total_executado, new.inicio, new.termino,
       new.status, new.interno, new.origem, new.sincronizado_em, new.logo_path, new.pipefy_pipe_id
     ) is distinct from (
       old.nome, old.servico, old.total_previsto, old.total_executado, old.inicio, old.termino,
       old.status, old.interno, old.origem, old.sincronizado_em, old.logo_path, old.pipefy_pipe_id
     ) then
    raise exception 'CS só pode alterar indicadores do projeto (IDP, Eficiência de OKR, Eficiência por Membro)'
      using errcode = '42501';
  end if;
  return new;
end $$;

-- painel passa a trazer a logo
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
  p.logo_path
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
