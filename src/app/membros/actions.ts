"use server";

import { revalidatePath } from "next/cache";
import { supabaseServer } from "@/lib/supabase/server";

export type Estado = { erro?: string; ok?: string } | undefined;

export async function salvarMembro(id: number, _: Estado, f: FormData): Promise<Estado> {
  const supabase = await supabaseServer();
  const email = String(f.get("email") ?? "").trim().toLowerCase() || null;
  if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { erro: "E-mail inválido." };
  const { error, count } = await supabase.from("membros").update({
    email, papel: String(f.get("papel")), ativo: f.get("ativo") === "on",
  }, { count: "exact" }).eq("id", id);
  if (error) return { erro: error.message.includes("duplicate") ? "Esse e-mail já está em outro membro." : error.message };
  if (!count) return { erro: "Só diretoria e cyber podem alterar membros." };
  revalidatePath("/membros");
  return { ok: "Salvo." };
}

export async function novoMembro(_: Estado, f: FormData): Promise<Estado> {
  const supabase = await supabaseServer();
  const nome = String(f.get("nome") ?? "").trim();
  if (!nome) return { erro: "Informe o nome." };
  const email = String(f.get("email") ?? "").trim().toLowerCase() || null;
  const { error } = await supabase.from("membros").insert({ nome, email, papel: String(f.get("papel")), cargo: String(f.get("cargo") ?? "") || null });
  if (error) return { erro: error.message.includes("duplicate") ? "Já existe membro com esse nome ou e-mail." : error.message };
  revalidatePath("/membros");
  return { ok: "Membro cadastrado." };
}

/** Desliga: desativa, tira das equipes dos projetos em andamento e apaga o login. O histórico fica. */
export async function desligarMembro(id: number): Promise<Estado> {
  const supabase = await supabaseServer();
  const { data, error } = await supabase.rpc("desligar_membro", { p_membro: id });
  if (error) {
    const msg = error.message.replace(/\s*\(permission\)$/, "");
    return { erro: error.code === "42501" ? msg : `Não foi possível desligar: ${msg}` };
  }
  const r = data as { equipes_removidas: number; login_apagado: boolean };
  revalidatePath("/membros");
  revalidatePath("/capacidade");
  revalidatePath("/");
  return {
    ok: `Desligado. Saiu de ${r.equipes_removidas} equipe(s) de projeto em andamento${r.login_apagado ? " e o login foi apagado" : ""}.`,
  };
}
