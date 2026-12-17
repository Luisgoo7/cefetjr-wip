# Testes do banco

Aplica todas as migrações num Postgres em memória ([PGlite](https://pglite.dev)) com uma imitação mínima do Supabase
(`base.sql`: papéis `anon`/`authenticated`, `auth.users`, `auth.uid()`, `storage.objects`) e testa as regras de acesso
por papel: desligar membro, leitura da equipe, correção de lançamentos e alertas.

```bash
cd supabase/testes
npm install
npm test
```

Não precisa de Docker nem de acesso ao Supabase. Ao criar uma migração nova, acrescente os casos em `regras.test.mjs`.
