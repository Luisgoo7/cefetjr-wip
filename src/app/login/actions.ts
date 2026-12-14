"use server";

import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { supabaseServer } from "@/lib/supabase/server";

export type Estado = { erro?: string; ok?: string } | undefined;

export async function entrar(_: Estado, form: FormData): Promise<Estado> {
  const supabase = await supabaseServer();
  const { error } = await supabase.auth.signInWithPassword({
    email: String(form.get("email") ?? "").trim(),
    password: String(form.get("senha") ?? ""),
  });
  if (error) {
    if (error.message.toLowerCase().includes("confirm")) return { erro: "Confirme seu e-mail pelo link que enviamos antes de entrar." };
    return { erro: "E-mail ou senha incorretos." };
  }
  redirect("/");
}

export async function criarAcesso(_: Estado, form: FormData): Promise<Estado> {
  const email = String(form.get("email") ?? "").trim();
  const senha = String(form.get("senha") ?? "");
  if (senha.length < 8) return { erro: "A senha precisa ter pelo menos 8 caracteres." };
  if (senha !== String(form.get("senha2") ?? "")) return { erro: "As senhas não conferem." };

  const origem = (await headers()).get("origin") ?? "";
  const supabase = await supabaseServer();
  const { data, error } = await supabase.auth.signUp({
    email,
    password: senha,
    options: { emailRedirectTo: `${origem}/auth/callback` },
  });
  if (error) {
    if (error.message.toLowerCase().includes("autorizado") || error.message.toLowerCase().includes("database"))
      return { erro: "Este e-mail não está cadastrado. Peça para a diretoria cadastrar seu e-mail no WIP." };
    if (error.message.toLowerCase().includes("registered")) return { erro: "Este e-mail já tem acesso. Use a tela de entrar." };
    return { erro: error.message };
  }
  if (data.session) redirect("/");
  return { ok: "Acesso criado. Abra o link que enviamos para o seu e-mail para confirmar e depois entre." };
}

export async function sair() {
  const supabase = await supabaseServer();
  await supabase.auth.signOut();
  redirect("/login");
}
