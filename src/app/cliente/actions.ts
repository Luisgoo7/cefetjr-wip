"use server";

import { revalidatePath } from "next/cache";
import { supabaseServer } from "@/lib/supabase/server";

type Estado = { erro?: string; ok?: string } | undefined;
const txt = (f: FormData, k: string) => String(f.get(k) ?? "").trim() || null;
const numero = (f: FormData, k: string) => { const v = txt(f, k); return v === null ? null : Number(v.replace(",", ".")); };
const SEM = "Seu perfil não pode editar a aba deste cliente.";

function fim(error: { message: string; code?: string } | null, ok: string): Estado {
  if (error) return { erro: error.code === "42501" ? SEM : error.message };
  revalidatePath("/cliente");
  return { ok };
}

export async function salvarResumoCliente(projetoId: number, _: Estado, f: FormData): Promise<Estado> {
  const supabase = await supabaseServer();
  const { error } = await supabase.from("projeto_cliente").upsert({
    projeto_id: projetoId, desafio: txt(f, "desafio"), solucao: txt(f, "solucao"),
    depoimento: txt(f, "depoimento"), depoimento_autor: txt(f, "depoimento_autor"),
  });
  return fim(error, "Resumo salvo.");
}

export async function salvarValor(projetoId: number, valorId: number | null, _: Estado, f: FormData): Promise<Estado> {
  const supabase = await supabaseServer();
  const titulo = txt(f, "titulo");
  const antes = numero(f, "antes"), depois = numero(f, "depois");
  if (!titulo) return { erro: "Diga qual foi o resultado." };
  if (depois === null || Number.isNaN(depois) || Number.isNaN(antes)) return { erro: "Antes e depois precisam ser números." };
  const linha = { titulo, antes, depois, unidade: txt(f, "unidade"), descricao: txt(f, "descricao") };
  if (valorId === null) {
    const { data } = await supabase.rpc("eu").maybeSingle<{ membro_id: number }>();
    const { error } = await supabase.from("valor_gerado").insert({ ...linha, projeto_id: projetoId, criado_por: data?.membro_id ?? null });
    return fim(error, "Resultado adicionado.");
  }
  const { error, count } = await supabase.from("valor_gerado").update(linha, { count: "exact" }).eq("id", valorId).eq("projeto_id", projetoId);
  if (!error && !count) return { erro: SEM };
  return fim(error, "Resultado atualizado.");
}

export async function excluirValor(projetoId: number, valorId: number): Promise<Estado> {
  const supabase = await supabaseServer();
  const { error, count } = await supabase.from("valor_gerado").delete({ count: "exact" }).eq("id", valorId).eq("projeto_id", projetoId);
  if (!error && !count) return { erro: SEM };
  return fim(error, "Resultado excluído.");
}
