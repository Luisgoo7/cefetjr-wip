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
| Consultor | só leitura dos projetos em que está na equipe: visão geral, escopo e OKRs (sem diário, satisfação, contrato e valores) |

As regras ficam no banco (RLS), não só na tela. DE mentor e orientador seguem a mesma regra de leitura nos projetos em que estão.

## Funcionalidades do dia a dia

- **Meu dia** (`/meu-dia`): alertas, entregas atrasadas e da semana, entregas sob sua responsabilidade, check-ins de OKR pendentes e últimos registros.
- **Alertas** (contador no topo): entregas atrasadas ou vencendo em 7 dias, prazo do projeto vencido, diário parado há 14 dias,
  health score crítico (< 40) ou em queda (≥ 15 pontos), KR vencido, KR sem check-in há 14 dias e escopo sem entregas.
  Calculados na hora pela função `meus_alertas()`; "Dispensar" esconde por 7 dias ou até a situação mudar.
- **Desligar membro** (`/membros`): desativa, tira das equipes dos projetos em andamento (os encerrados guardam o histórico),
  apaga o login e impede que a planilha coloque a pessoa de volta. Para reativar, marque "ativo" e a pessoa cria a senha de novo.
- **Esqueci minha senha**: link no login → e-mail com link → `/redefinir-senha`.
- **Corrigir lançamentos**: itens do escopo (nome, prazo, peso, macroetapa, responsável, excluir), diário (o autor por 24h,
  a diretoria sempre), NPS/C-SAT/CES lançados no app, health score, medições e check-ins de OKR. Toda correção vai para o diário.

## Estrutura

```
src/                 app Next.js
supabase/migrations  SQL do banco, em ordem (aplicar na sequência)
supabase/testes      testes das migrações e das regras de acesso (Postgres em memória)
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

## Configuração do Supabase (Auth)

- **URL Configuration → Redirect URLs:** incluir `https://cefetjr-wip.vercel.app/auth/callback**`
  (o link de "Esqueci minha senha" volta para `/auth/callback?next=/redefinir-senha`). Para os previews da Vercel, adicionar o domínio de preview também.
- **E-mail:** o SMTP padrão do Supabase manda poucos e-mails por hora. Para uso real, configurar um SMTP próprio
  (Authentication → Emails → SMTP Settings).
- O link de redefinição precisa ser aberto no mesmo navegador em que a pessoa pediu (fluxo PKCE).

Nunca versionar `.env*`, tokens ou o `sync_token`.
