# WIP · CEFET Jr.

Controle de projetos da CEFET Jr. Consultoria: painel de projetos, escopo visual, carteira de registros,
satisfação do cliente (NPS / C-SAT / CES) e indicadores — cada papel vendo o que é seu.

- **App:** https://cefetjr-wip.vercel.app
- **Stack:** Next.js 16 (App Router) + Supabase (Postgres, Auth, Storage, Edge Functions) + Vercel

## Papéis

| Papel | Acesso |
|---|---|
| Diretoria / Cyber | tudo |
| Gerente | só projetos em que é gerente; escopo, logo, documentos, indicadores |
| CS | só projetos em que é CS; NPS/C-SAT/CES e todos os indicadores do projeto |
| Consultor | sem acesso ao app |

As regras ficam no banco (RLS), não só na tela.

## Estrutura

```
src/                 app Next.js
supabase/migrations  SQL do banco, em ordem (aplicar na sequência)
docs/                guias (ex.: token do Pipefy)
```

## Rodando local

```bash
npm install
# .env.local
# NEXT_PUBLIC_SUPABASE_URL=...
# NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=...
npm run dev
```

## Integrações

- **Planilha WIP (Google Sheets):** RPC `sync_planilha(token, payload)` — planilha é dona de cadastro e equipe.
- **Pipefy:** edge function `pipefy` (token no secret `PIPEFY_TOKEN`); cada projeto tem um pipe `[PJT] <nome>`.

Nunca versionar `.env*`, tokens ou o `sync_token`.
