import { redirect } from "next/navigation";
import { supabaseServer } from "./supabase/server";

export type Papel = "diretor" | "cyber" | "gerente" | "cs" | "consultor";
export type Eu = { membro_id: number; nome: string; papel: Papel; email: string };

export const acessoTotal = (p: Papel) => p === "diretor" || p === "cyber";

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
  if (data.papel === "consultor") redirect("/login?erro=consultor");
  return { supabase, eu: data };
}
