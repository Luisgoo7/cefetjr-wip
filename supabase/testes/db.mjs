// Sobe um Postgres em memória (PGlite) com todas as migrações do repositório.
import { PGlite } from "@electric-sql/pglite";
import { citext } from "@electric-sql/pglite/contrib/citext";
import { unaccent } from "@electric-sql/pglite/contrib/unaccent";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

export async function criarBanco(pastaMigracoes, { ate } = {}) {
  if (pastaMigracoes instanceof URL) pastaMigracoes = fileURLToPath(pastaMigracoes);
  const db = new PGlite({ extensions: { citext, unaccent, pgcrypto } });
  await db.exec(readFileSync(new URL("./base.sql", import.meta.url), "utf8"));
  const arquivos = readdirSync(pastaMigracoes).filter((f) => f.endsWith(".sql")).sort();
  for (const f of arquivos) {
    if (ate && f > ate) break;
    let sql = readFileSync(join(pastaMigracoes, f), "utf8")
      .replace(/create extension if not exists pg_cron;/g, "")
      .replace(/create extension if not exists pg_net with schema extensions;/g, "");
    // o valor novo do enum precisa estar commitado antes de ser usado
    const partes = sql.includes("-- etapa 2") ? sql.split("-- etapa 2") : [sql];
    for (const p of partes) {
      try { await db.exec(p); }
      catch (e) { throw new Error(`${f}: ${e.message}`); }
    }
  }
  return db;
}

/** Roda fn como um usuário logado (papel authenticated + auth.uid()). */
export async function como(db, uid, fn) {
  return db.transaction(async (tx) => {
    await tx.exec(`set local role authenticated; select set_config('request.jwt.claim.sub', '${uid ?? ""}', true);`);
    return fn(tx);
  });
}
