-- Link da pasta do Google Drive do projeto e de cada macroetapa (o gerente cola o link).
-- Só links do Google Drive/Docs são aceitos.
alter table public.projetos add column if not exists drive_url text
  check (drive_url is null or drive_url ~ '^https://(drive|docs)\.google\.com/');
alter table public.escopo_itens add column if not exists drive_url text
  check (drive_url is null or drive_url ~ '^https://(drive|docs)\.google\.com/');
