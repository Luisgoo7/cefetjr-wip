import { redirect } from "next/navigation";
import { supabaseServer } from "./supabase/server";
import type { Recurso } from "./permissoes";

export type Papel = "diretor" | "cyber" | "gerente" | "cs" | "consultor";
export type Eu = { membro_id: number; nome: string; papel: Papel; email: string };

export const acessoTotal = (p: Papel) => p === "diretor" || p === "cyber";
/** Consultor só lê os projetos em que está na equipe (o banco garante). */
export const soLeitura = (p: Papel) => p === "consultor";

export const NOME_PAPEL: Record<Papel, string> = {
  diretor: "Diretoria",
  cyber: "Cyber · suporte",
  gerente: "Gerente",
  cs: "Customer Success",
  consultor: "Consultor(a)",
};

/** Usuário logado + membro vinculado. Sem vínculo/sem acesso → login. */
export async function exigirEu() {
  const supabase = await supabaseServer();
  const { data, error } = await supabase.rpc("eu").maybeSingle<Eu>();
  if (error || !data) redirect("/login?erro=sem-acesso");
  const { data: limites } = data.papel === "diretor" || data.papel === "consultor"
    ? { data: [] }
    : await supabase.from("permissoes_papel").select("recurso").eq("papel", data.papel).eq("permitido", false);
  const bloqueados = new Set((limites ?? []).map((l) => l.recurso as string));
  /** false quando a diretoria desligou esse poder para o perfil (o banco também bloqueia) */
  const pode = (r: Recurso) => !bloqueados.has(r);
  return { supabase, eu: data, pode };
}
