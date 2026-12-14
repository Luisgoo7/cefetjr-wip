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
