# Projeto DEMO — "[DEMO] Padaria Pão de Ouro"

Projeto fictício (id 76 no banco de produção) criado em 2026-12-14 para mostrar um projeto completo no WIP.
Todos os dados são falsos; as pessoas são membros fictícios ("Gerente Demo", "CS Demo", "Consultora Demo A",
"Consultor Demo B", "Orientador Demo"), por isso o DEMO só aparece para diretoria e cyber.

Conteúdo:
- equipe fictícia; status "Em andamento"; 01/09/2026 → 26/02/2027
- escopo: 4 macroetapas, 8 entregas (50% concluído, 1 atrasada)
- documento de escopo em PDF (`76/escopo-pao-de-ouro-v1.pdf`) e logo (`76/logo-pao-de-ouro.png`) no bucket `projetos`
- avaliações: NPS 9, C-SAT 88 → 92, CES 4,3
- indicador "Desperdício de produção" (18,5% → 15,2% → 12,8%)
- OKRs: 2 objetivos, 4 KRs, 6 check-ins
- carteira: registros manuais (kickoff, entregas, feedback, risco, nota) + automáticos com datas espalhadas

Para remover tudo:

```sql
delete from public.projetos where nome = '[DEMO] Padaria Pão de Ouro';           -- cascata: equipe, escopo, docs, OKRs, carteira
delete from public.membros where nome in ('Gerente Demo','CS Demo','Consultora Demo A','Consultor Demo B','Orientador Demo');
-- e apagar a pasta 76/ do bucket "projetos" no Storage
```

Os arquivos foram enviados pela edge function `demo-upload` (só aceita caminhos `76/…` e exige o token do sync).
