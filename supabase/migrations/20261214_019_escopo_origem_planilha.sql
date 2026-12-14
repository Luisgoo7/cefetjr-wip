-- Escopos importados da planilha oficial de escopos ([OFICIAL] - Escopos de Projetos 2026).
alter table public.escopo_itens drop constraint escopo_itens_origem_check;
alter table public.escopo_itens add constraint escopo_itens_origem_check
  check (origem in ('app', 'pipefy', 'planilha'));
