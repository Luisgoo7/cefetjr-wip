import { criarBanco, como } from "./db.mjs";

const db = await criarBanco(process.argv[2] ?? new URL("../migrations", import.meta.url));
let falhas = 0, ok = 0;
const testar = async (nome, fn) => {
  try { await fn(); ok++; console.log("  ok  ", nome); }
  catch (e) { falhas++; console.log("  FALHOU", nome, "→", e.message); }
};
const igual = (a, b, msg = "") => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${msg} esperado ${JSON.stringify(b)}, veio ${JSON.stringify(a)}`); };
const deveFalhar = async (fn, trecho) => {
  try { await fn(); } catch (e) { if (trecho && !e.message.includes(trecho)) throw new Error("erro diferente: " + e.message); return; }
  throw new Error("deveria ter falhado");
};
const q = async (sql, p) => (await db.query(sql, p)).rows;

// ---------- dados ----------
const U = {};
for (const [k, papel] of [["dir", "diretor"], ["cyb", "cyber"], ["ger", "gerente"], ["cs", "cs"], ["con", "consultor"], ["con2", "consultor"]]) {
  // o trigger de vínculo exige o membro antes do login
  const [{ id }] = await q(`insert into public.membros (nome, email, papel) values ($1, $2, $3) returning id`, [`Pessoa ${k}`, `${k}+m@x.com`, papel]);
  const [{ id: uid }] = await q(`insert into auth.users (email) values ($1) returning id`, [`${k}+m@x.com`]);
  U[k] = { uid, id: Number(id) };
}
const proj = async (nome, status) => Number((await q(`insert into public.projetos (nome, status, inicio, origem) values ($1, $2, current_date - 60, 'app') returning id`, [nome, status]))[0].id);
const P1 = await proj("Projeto Ativo", "Em andamento");
const P2 = await proj("Projeto Finalizado", "Finalizado");
const P3 = await proj("Projeto Outro", "Em andamento");
const equipe = (p, m, f, origem = "app") => q(`insert into public.projeto_membros (projeto_id, membro_id, funcao, origem) values ($1,$2,$3,$4)`, [p, m, f, origem]);
await equipe(P1, U.ger.id, "gerente"); await equipe(P1, U.cs.id, "cs");
await equipe(P1, U.con.id, "consultor", "planilha"); await equipe(P1, U.con2.id, "consultor");
await equipe(P2, U.con.id, "consultor");
await equipe(P3, U.cyb.id, "gerente");
const item = async (p, titulo, prazo, extra = {}) => Number((await q(
  `insert into public.escopo_itens (projeto_id, titulo, tipo, prazo, status, pai_id) values ($1,$2,$3,$4,$5,$6) returning id`,
  [p, titulo, extra.tipo ?? "entrega", prazo, extra.status ?? "nao_iniciado", extra.pai ?? null]))[0].id);
const macro = await item(P1, "Diagnóstico", null, { tipo: "macroetapa" });
const atrasada = await item(P1, "Mapa AS-IS", "2026-01-10", { pai: macro });
const proxima = await item(P1, "Relatório", null, { pai: macro });
await q(`update public.escopo_itens set prazo = current_date + 3 where id = $1`, [proxima]);

console.log("\n1. Desligar membro");
await testar("gerente não desliga ninguém", () => deveFalhar(() => como(db, U.ger.uid, (t) => t.query("select public.desligar_membro($1)", [U.con.id])), "diretoria"));
await testar("cyber não desliga diretor", () => deveFalhar(() => como(db, U.cyb.uid, (t) => t.query("select public.desligar_membro($1)", [U.dir.id])), "diretoria"));
await testar("diretor não desliga a si mesmo", () => deveFalhar(() => como(db, U.dir.uid, (t) => t.query("select public.desligar_membro($1)", [U.dir.id])), "a si mesmo"));
await testar("diretor desliga consultor", async () => {
  const r = await como(db, U.dir.uid, (t) => t.query("select public.desligar_membro($1) as r", [U.con.id]));
  igual([r.rows[0].r.equipes_removidas, r.rows[0].r.login_apagado], [1, true]);
  const [m] = await q("select ativo, user_id from public.membros where id = $1", [U.con.id]);
  igual([m.ativo, m.user_id], [false, null], "membro");
  igual((await q("select count(*)::int n from auth.users where id = $1", [U.con.uid]))[0].n, 0, "login");
  igual((await q("select projeto_id from public.projeto_membros where membro_id = $1", [U.con.id])).map((x) => Number(x.projeto_id)), [P2], "fica só no projeto encerrado");
  igual((await q("select count(*)::int n from public.projeto_membros_exclusoes where membro_id = $1 and projeto_id = $2", [U.con.id, P1]))[0].n, 1, "exclusão p/ planilha");
  const reg = await q("select titulo from public.projeto_registros where projeto_id = $1 and tipo = 'equipe' and titulo like 'Saiu%'", [P1]);
  igual(reg.length, 1, "registro no diário");
});
await testar("sync não recoloca desligado (ignora em silêncio)", async () => {
  await q(`insert into public.projeto_membros (projeto_id, membro_id, funcao, origem) values ($1,$2,'consultor','planilha')`, [P3, U.con.id]);
  igual((await q("select count(*)::int n from public.projeto_membros where membro_id = $1 and projeto_id = $2", [U.con.id, P3]))[0].n, 0);
});
await testar("app recusa desligado na equipe", () => deveFalhar(() => como(db, U.dir.uid, (t) =>
  t.query(`insert into public.projeto_membros (projeto_id, membro_id, funcao) values ($1,$2,'consultor')`, [P3, U.con.id])), "desligada"));
await testar("desligado pode ser reativado e ganhar login de novo", async () => {
  await como(db, U.dir.uid, (t) => t.query("update public.membros set ativo = true where id = $1", [U.con.id]));
  await q(`insert into auth.users (email) values ('con+m@x.com')`);
  igual((await q("select user_id is not null as v from public.membros where id = $1", [U.con.id]))[0].v, true);
});

console.log("\n2. Leitura para a equipe (consultor)");
await testar("consultor vê só os projetos da equipe", async () => {
  const r = await como(db, U.con2.uid, (t) => t.query("select id from public.projetos order by id"));
  igual(r.rows.map((x) => Number(x.id)), [P1]);
});
await testar("consultor vê escopo, equipe e painel", async () => {
  const r = await como(db, U.con2.uid, async (t) => [
    (await t.query("select count(*)::int n from public.escopo_itens where projeto_id = $1", [P1])).rows[0].n,
    (await t.query("select count(*)::int n from public.projeto_membros where projeto_id = $1", [P1])).rows[0].n,
    (await t.query("select gerentes from public.painel_projetos where projeto_id = $1", [P1])).rows[0]?.gerentes,
  ]);
  igual(r, [3, 3, "Pessoa ger"]); // o consultor desligado no teste 1 já saiu
});
await testar("consultor não vê diário nem satisfação", async () => {
  await q(`insert into public.health_scores (projeto_id, nota, registrado_por) values ($1, 80, $2)`, [P1, U.cs.id]);
  const r = await como(db, U.con2.uid, async (t) => [
    (await t.query("select count(*)::int n from public.projeto_registros")).rows[0].n,
    (await t.query("select count(*)::int n from public.health_scores")).rows[0].n,
  ]);
  igual(r, [0, 0]);
});
await testar("consultor não altera escopo", async () => {
  const r = await como(db, U.con2.uid, (t) => t.query("update public.escopo_itens set titulo = 'x' where projeto_id = $1", [P1]));
  igual(r.affectedRows, 0);
});
await testar("consultor não escreve no diário", () => deveFalhar(() => como(db, U.con2.uid, (t) =>
  t.query(`insert into public.projeto_registros (projeto_id, tipo, titulo, autor_id) values ($1,'nota','x',$2)`, [P1, U.con2.id]))));
await testar("consultor vê só escopo e logo; contrato não", async () => {
  await q(`update public.projetos set logo_path = $1 where id = $2`, [`${P1}/logo.png`, P1]);
  for (const [tipo, arq] of [["escopo", "escopo.pdf"], ["contrato", "contrato.pdf"]]) {
    await q(`insert into public.projeto_documentos (projeto_id, tipo, titulo, storage_path) values ($1,$2,$3,$4)`, [P1, tipo, tipo, `${P1}/${arq}`]);
  }
  for (const arq of ["logo.png", "escopo.pdf", "contrato.pdf"]) await q(`insert into storage.objects (bucket_id, name) values ('projetos', $1)`, [`${P1}/${arq}`]);
  const r = await como(db, U.con2.uid, async (t) => [
    (await t.query("select tipo from public.projeto_documentos order by tipo")).rows.map((x) => x.tipo),
    (await t.query("select name from storage.objects order by name")).rows.map((x) => x.name),
  ]);
  igual(r, [["escopo"], [`${P1}/escopo.pdf`, `${P1}/logo.png`]]);
  // o gerente continua vendo tudo
  const g = await como(db, U.ger.uid, (t) => t.query("select count(*)::int n from storage.objects"));
  igual(g.rows[0].n, 3);
});
await testar("gerente segue sem ver projeto alheio", async () => {
  const r = await como(db, U.ger.uid, (t) => t.query("select id from public.projetos order by id"));
  igual(r.rows.map((x) => Number(x.id)), [P1]);
});

console.log("\n3. Corrigir lançamentos");
let reg;
await testar("autor edita o próprio registro no prazo", async () => {
  reg = Number((await como(db, U.ger.uid, (t) => t.query(`insert into public.projeto_registros (projeto_id, tipo, titulo, autor_id) values ($1,'nota','Reuniao',$2) returning id`, [P1, U.ger.id]))).rows[0].id);
  const r = await como(db, U.ger.uid, (t) => t.query("update public.projeto_registros set titulo = 'Reunião' where id = $1", [reg]));
  igual(r.affectedRows, 1);
});
await testar("outra pessoa não edita o registro", async () => {
  const r = await como(db, U.cs.uid, (t) => t.query("update public.projeto_registros set titulo = 'x' where id = $1", [reg]));
  igual(r.affectedRows, 0);
});
await testar("depois de 24h só a diretoria edita/exclui", async () => {
  await q("update public.projeto_registros set criado_em = now() - interval '2 days' where id = $1", [reg]);
  const a = await como(db, U.ger.uid, (t) => t.query("update public.projeto_registros set titulo = 'x' where id = $1", [reg]));
  const b = await como(db, U.ger.uid, (t) => t.query("delete from public.projeto_registros where id = $1", [reg]));
  const c = await como(db, U.dir.uid, (t) => t.query("update public.projeto_registros set titulo = 'Corrigido' where id = $1", [reg]));
  igual([a.affectedRows, b.affectedRows, c.affectedRows], [0, 0, 1]);
});
await testar("autor não transforma registro em automático", () => deveFalhar(() => como(db, U.ger.uid, async (t) => {
  const id = (await t.query(`insert into public.projeto_registros (projeto_id, tipo, titulo, autor_id) values ($1,'nota','y',$2) returning id`, [P1, U.ger.id])).rows[0].id;
  await t.query("update public.projeto_registros set automatico = true where id = $1", [id]);
}), "row-level security"));
await testar("editar item do escopo vai para o diário", async () => {
  await como(db, U.ger.uid, (t) => t.query("update public.escopo_itens set titulo = 'Mapa AS-IS v2', peso = 2 where id = $1", [atrasada]));
  const r = await q("select titulo from public.projeto_registros where projeto_id = $1 and tipo = 'escopo' order by id desc limit 1", [P1]);
  igual(r[0].titulo, '"Mapa AS-IS v2" editada: título, peso');
});
await testar("excluir item do escopo vai para o diário", async () => {
  const extra = await item(P1, "Item errado", null, { pai: macro });
  const r = await como(db, U.cs.uid, (t) => t.query("delete from public.escopo_itens where id = $1", [extra]));
  igual(r.affectedRows, 1);
  const l = await q("select titulo from public.projeto_registros where projeto_id = $1 and tipo = 'escopo' order by id desc limit 1", [P1]);
  igual(l[0].titulo, 'Escopo: entrega "Item errado" excluída');
});
await testar("importação do Pipefy não enche o diário", async () => {
  const conta = async () => (await q("select count(*)::int n from public.projeto_registros where projeto_id = $1 and tipo = 'escopo'", [P3]))[0].n;
  const card = (titulo) => JSON.stringify([{ id: "c1", title: titulo, url: "https://x", created_at: "2026-01-01T00:00:00Z", due_date: null,
    current_phase: { name: "Em andamento", done: false }, fields: [], assignees: [], phases_history: [] }]);
  const antes = await conta();
  await q("select public.importar_pipefy($1, $2::jsonb)", [P3, card("Card A")]);
  igual((await q("select titulo from public.escopo_itens where pipefy_card_id = 'c1'"))[0]?.titulo, "Card A", "importou");
  await q("select public.importar_pipefy($1, $2::jsonb)", [P3, card("Card B")]);
  await q("select public.importar_pipefy($1, '[]'::jsonb)", [P3]);
  igual(await conta(), antes);
});
await testar("CS corrige o próprio health score; gerente não", async () => {
  const [{ id }] = await q("select id from public.health_scores where projeto_id = $1", [P1]);
  const a = await como(db, U.cs.uid, (t) => t.query("update public.health_scores set nota = 35 where id = $1", [id]));
  const b = await como(db, U.ger.uid, (t) => t.query("update public.health_scores set nota = 90 where id = $1", [id]));
  igual([a.affectedRows, b.affectedRows], [1, 0]);
  const l = await q("select titulo from public.projeto_registros where projeto_id = $1 order by id desc limit 1", [P1]);
  igual(l[0].titulo, "Health score corrigido: 80 → 35/100");
});
await testar("CS corrige NPS lançado errado", async () => {
  const id = (await como(db, U.cs.uid, (t) => t.query(`insert into public.avaliacoes_cs (projeto_id, tipo, valor, registrado_por) values ($1,'nps',9,$2) returning id`, [P1, U.cs.id]))).rows[0].id;
  const a = await como(db, U.cs.uid, (t) => t.query("update public.avaliacoes_cs set valor = 8 where id = $1", [id]));
  const b = await como(db, U.cs.uid, (t) => t.query("delete from public.avaliacoes_cs where id = $1", [id]));
  igual([a.affectedRows, b.affectedRows], [1, 1]);
});
await testar("excluir check-in volta o valor do KR", async () => {
  const [{ id: obj }] = await q(`insert into public.okr_objetivos (projeto_id, titulo) values ($1,'Obj') returning id`, [P1]);
  const [{ id: kr }] = await q(`insert into public.okr_krs (objetivo_id, projeto_id, titulo, meta) values ($1,$2,'KR',10) returning id`, [obj, P1]);
  const ci = async (v) => (await como(db, U.ger.uid, (t) => t.query(`insert into public.okr_checkins (kr_id, valor, registrado_por) values ($1,$2,$3) returning id`, [kr, v, U.ger.id]))).rows[0].id;
  await ci(3); const errado = await ci(30);
  igual(Number((await q("select valor_atual from public.okr_krs where id = $1", [kr]))[0].valor_atual), 30);
  await como(db, U.ger.uid, (t) => t.query("delete from public.okr_checkins where id = $1", [errado]));
  igual(Number((await q("select valor_atual from public.okr_krs where id = $1", [kr]))[0].valor_atual), 3);
  // apagar o KR inteiro (cascata) não quebra
  await q("delete from public.okr_krs where id = $1", [kr]);
});

console.log("\n4. Alertas");
const alertas = (uid) => como(db, uid, (t) => t.query("select chave, projeto_id, tipo, gravidade, titulo from public.meus_alertas()")).then((r) => r.rows);
await testar("gerente recebe os alertas do projeto dele", async () => {
  await q("update public.projetos set termino = current_date - 1 where id = $1", [P1]);
  await q("update public.projeto_registros set criado_em = now() - interval '20 days' where projeto_id = $1 and not automatico", [P1]);
  await q(`insert into public.health_scores (projeto_id, nota, registrado_por, registrado_em) values ($1, 20, $2, now() + interval '1 minute')`, [P1, U.cs.id]);
  const a = await alertas(U.ger.uid);
  const tipos = a.map((x) => x.tipo).sort();
  igual(tipos, ["diario_parado", "entrega_atrasada", "entrega_vencendo", "health", "prazo_projeto"].sort());
  igual(a[0].gravidade, 3, "mais graves primeiro");
  if (!a.every((x) => Number(x.projeto_id) === P1)) throw new Error("projeto errado");
  console.log("       ", a.map((x) => x.titulo).join(" | "));
});
await testar("dispensar esconde o alerta até a situação mudar", async () => {
  const [primeiro] = await alertas(U.ger.uid);
  await como(db, U.ger.uid, (t) => t.query("insert into public.alertas_dispensados (membro_id, chave) values ($1,$2)", [U.ger.id, primeiro.chave]));
  if ((await alertas(U.ger.uid)).some((x) => x.chave === primeiro.chave)) throw new Error("ainda aparece");
  // outra pessoa não dispensa em nome do gerente
  await deveFalhar(() => como(db, U.cs.uid, (t) => t.query("insert into public.alertas_dispensados (membro_id, chave) values ($1,'x')", [U.ger.id])), "row-level security");
});
await testar("consultor não recebe alertas", async () => igual((await alertas(U.con2.uid)).length, 0));
await testar("diretoria vê alertas de todos os projetos em andamento", async () => {
  const ps = [...new Set((await alertas(U.dir.uid)).map((x) => Number(x.projeto_id)))].sort();
  igual(ps, [P1, P3].sort((a, b) => a - b));
});

// ---------------------------------------------------------------- renomear membro
await testar("renomear guarda o nome antigo e a planilha não duplica a pessoa", async () => {
  const antes = (await q("select count(*)::int n from public.membros"))[0].n;
  await como(db, U.cyb.uid, (t) => t.query("update public.membros set nome = '  Nome   Corrigido ' where id = $1", [U.con2.id]));
  igual((await q("select nome from public.membros where id = $1", [U.con2.id]))[0].nome, "Nome Corrigido");
  igual(Number((await q("select private.resolver_membro('Pessoa con2') id"))[0].id), Number(U.con2.id), "nome antigo");
  igual(Number((await q("select private.resolver_membro('nome corrigido') id"))[0].id), Number(U.con2.id), "nome novo");
  igual((await q("select count(*)::int n from public.membros"))[0].n, antes, "ninguém duplicado");
});
await testar("renomear recusa nome de outra pessoa, mesmo com acento diferente", () => deveFalhar(() => como(db, U.dir.uid, (t) =>
  t.query("update public.membros set nome = 'PÊSSOA ger' where id = $1", [U.con2.id])), "outra pessoa"));
await testar("renomear recusa nome antigo de outra pessoa", () => deveFalhar(() => como(db, U.dir.uid, (t) =>
  t.query("update public.membros set nome = 'Pessoa con2' where id = $1", [U.ger.id])), "outra pessoa"));
await testar("renomear recusa nome vazio", () => deveFalhar(() => como(db, U.dir.uid, (t) =>
  t.query("update public.membros set nome = '  ' where id = $1", [U.con2.id])), "Informe o nome"));
await testar("dá para voltar ao nome antigo", async () => {
  await como(db, U.dir.uid, (t) => t.query("update public.membros set nome = 'Pessoa con2' where id = $1", [U.con2.id]));
  igual(Number((await q("select private.resolver_membro('Nome Corrigido') id"))[0].id), Number(U.con2.id));
});
await testar("gerente não renomeia ninguém", async () => {
  const r = await como(db, U.ger.uid, (t) => t.query("update public.membros set nome = 'Invasor' where id = $1", [U.con2.id]));
  igual(r.affectedRows ?? 0, 0);
});

console.log(`\n${ok} ok, ${falhas} falha(s)`);
process.exit(falhas ? 1 : 0);
