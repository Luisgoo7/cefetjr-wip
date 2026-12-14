# Token do Pipefy — passo a passo

**Quem faz:** alguém que seja **membro** (não leitor) de todos os pipes de projetos.

1. Acesse https://app.pipefy.com/tokens
2. Clique em **Gerar novo token** → nome: `Integração WIP`
3. **Copie o token** (ele só aparece uma vez)
4. Acesse https://supabase.com/dashboard → projeto **cefetjr-wip** → **Edge Functions** → **Secrets**
5. **Add new secret** → Name: `PIPEFY_TOKEN` → Value: cole o token → **Save**
6. Avise que está feito — **não mande o token por chat/WhatsApp**

**Mande também (pode ser no chat):**
- Link de cada pipe (ex.: `app.pipefy.com/pipes/123456`)
- Nome do campo onde fica o **IDP**
- Qual fase do Pipefy = qual status (Em andamento, Finalizado, Cancelado...)
