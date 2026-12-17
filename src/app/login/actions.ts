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

/** Envia o link de redefinição. A resposta é a mesma exista ou não a conta, para não revelar quem tem acesso. */
export async function pedirNovaSenha(_: Estado, form: FormData): Promise<Estado> {
  const email = String(form.get("email") ?? "").trim();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { erro: "Informe um e-mail válido." };
  const origem = (await headers()).get("origin") ?? "";
  const supabase = await supabaseServer();
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${origem}/auth/callback?next=/redefinir-senha`,
  });
  if (error && error.status === 429) return { erro: "Muitos pedidos seguidos. Espere alguns minutos e tente de novo." };
  return { ok: "Se este e-mail tiver acesso ao WIP, enviamos um link para criar uma nova senha. Abra-o neste mesmo navegador." };
}

/** Grava a nova senha (a sessão vem do link do e-mail). */
export async function definirNovaSenha(_: Estado, form: FormData): Promise<Estado> {
  const senha = String(form.get("senha") ?? "");
  if (senha.length < 8) return { erro: "A senha precisa ter pelo menos 8 caracteres." };
  if (senha !== String(form.get("senha2") ?? "")) return { erro: "As senhas não conferem." };
  const supabase = await supabaseServer();
  const { error } = await supabase.auth.updateUser({ password: senha });
  if (error) {
    if (error.code === "same_password") return { erro: "A nova senha precisa ser diferente da anterior." };
    if (error.code === "weak_password") return { erro: "Senha fraca demais. Misture letras, números e símbolos." };
    if (error.status === 401 || error.code === "session_not_found") return { erro: "O link expirou. Peça um novo em Esqueci minha senha." };
    return { erro: error.message };
  }
  redirect("/?aviso=senha");
}

export async function sair() {
  const supabase = await supabaseServer();
  await supabase.auth.signOut();
  redirect("/login");
}
