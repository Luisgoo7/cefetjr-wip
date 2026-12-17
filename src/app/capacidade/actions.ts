"use server";

import { revalidatePath } from "next/cache";
import { supabaseServer } from "@/lib/supabase/server";

type Estado = { erro?: string; ok?: string } | undefined;

export async function definirLimite(membroId: number, f: FormData): Promise<Estado> {
  const v = String(f.get("limite") ?? "");
  const supabase = await supabaseServer();
  const { error, count } = await supabase.from("membros")
    .update({ disponibilidade_projetos: /^\d{1,2}$/.test(v) ? Number(v) : null }, { count: "exact" }).eq("id", membroId);
  if (error || !count) return { erro: "Não foi possível salvar o limite. Seu perfil pode estar sem permissão para alterar membros." };
  revalidatePath("/capacidade");
  return { ok: "Limite salvo." };
}

export async function alocar(_: Estado, f: FormData): Promise<Estado> {
  const membro = Number(f.get("membro_id")), projeto = Number(f.get("projeto_id"));
  if (!membro || !projeto) return { erro: "Escolha a pessoa e o projeto." };
  const supabase = await supabaseServer();
  const { error } = await supabase.from("projeto_membros").insert({ projeto_id: projeto, membro_id: membro, funcao: String(f.get("funcao")) });
  if (error?.code === "23505") return { erro: "Essa pessoa já está nessa função no projeto." };
  if (error) return { erro: error.code === "42501" ? "Seu perfil está sem permissão para editar equipes." : error.message };
  revalidatePath("/capacidade");
  revalidatePath(`/projetos/${projeto}`);
  return { ok: "Alocação feita." };
}
