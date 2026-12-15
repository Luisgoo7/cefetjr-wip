"use server";

import { revalidatePath } from "next/cache";
import { supabaseServer } from "@/lib/supabase/server";

export type Estado = { erro?: string; ok?: string } | undefined;

const txt = (f: FormData, k: string) => {
  const v = String(f.get(k) ?? "").trim();
  return v === "" ? null : v;
};
const numero = (f: FormData, k: string) => {
  const v = txt(f, k);
  return v === null ? null : Number(v.replace(",", "."));
};

async function ctx() {
  const supabase = await supabaseServer();
  const { data } = await supabase.rpc("eu").maybeSingle<{ membro_id: number }>();
  return { supabase, membroId: data?.membro_id ?? null };
}

function fim(projetoId: number, error: { message: string } | null, ok: string): Estado {
  if (error) {
    const sem = error.message.includes("row-level security") || error.message.includes("42501") || error.message.includes("permission");
    return { erro: sem ? "Seu perfil não pode fazer essa alteração neste projeto." : error.message };
  }
  revalidatePath(`/projetos/${projetoId}`);
  revalidatePath("/");
  return { ok };
}

export async function adicionarRegistro(projetoId: number, _: Estado, f: FormData): Promise<Estado> {
  const { supabase, membroId } = await ctx();
  const titulo = txt(f, "titulo");
  if (!titulo) return { erro: "Dê um título ao registro." };
  const { error } = await supabase.from("projeto_registros").insert({
    projeto_id: projetoId, tipo: txt(f, "tipo") ?? "nota", titulo, descricao: txt(f, "descricao"),
    data_referencia: txt(f, "data") ?? undefined, autor_id: membroId,
  });
  return fim(projetoId, error, "Registro adicionado à carteira.");
}

export async function adicionarItemEscopo(projetoId: number, _: Estado, f: FormData): Promise<Estado> {
  const { supabase } = await ctx();
  const titulo = txt(f, "titulo");
  if (!titulo) return { erro: "Dê um nome à entrega ou macroetapa." };
  const { error } = await supabase.from("escopo_itens").insert({
    projeto_id: projetoId, titulo, tipo: txt(f, "tipo") ?? "entrega", pai_id: numero(f, "pai_id"),
    prazo: txt(f, "prazo"), peso: numero(f, "peso") ?? 1, descricao: txt(f, "descricao"),
    ordem: Date.now() % 1_000_000,
  });
  return fim(projetoId, error, "Item adicionado ao escopo.");
}

export async function mudarStatusItem(projetoId: number, itemId: number, f: FormData) {
  const { supabase } = await ctx();
  const status = txt(f, "status") ?? "nao_iniciado";
  await supabase.from("escopo_itens").update({
    status, concluido_em: status === "concluido" ? new Date().toISOString().slice(0, 10) : null,
  }).eq("id", itemId);
  revalidatePath(`/projetos/${projetoId}`);
}

export async function registrarDocumento(projetoId: number, titulo: string, caminho: string, tipo: string): Promise<Estado> {
  const { supabase, membroId } = await ctx();
  const { error } = await supabase.from("projeto_documentos").insert({
    projeto_id: projetoId, titulo, storage_path: caminho, tipo, enviado_por: membroId,
  });
  if (error) await supabase.storage.from("projetos").remove([caminho]);
  return fim(projetoId, error, "Documento anexado.");
}

export async function salvarLogo(projetoId: number, caminho: string): Promise<Estado> {
  const { supabase } = await ctx();
  const { data: antes } = await supabase.from("projetos").select("logo_path").eq("id", projetoId).maybeSingle();
  const { error, count } = await supabase.from("projetos").update({ logo_path: caminho }, { count: "exact" }).eq("id", projetoId);
  if (error || !count) {
    await supabase.storage.from("projetos").remove([caminho]);
    return { erro: "Só o gerente do projeto ou a diretoria podem trocar a logo." };
  }
  if (antes?.logo_path && antes.logo_path !== caminho) await supabase.storage.from("projetos").remove([antes.logo_path]);
  return fim(projetoId, null, "Logo atualizada.");
}

export async function criarObjetivo(projetoId: number, _: Estado, f: FormData): Promise<Estado> {
  const { supabase, membroId } = await ctx();
  const titulo = txt(f, "titulo");
  if (!titulo) return { erro: "Escreva o objetivo." };
  const { error } = await supabase.from("okr_objetivos").insert({
    projeto_id: projetoId, titulo, descricao: txt(f, "descricao"), periodo: txt(f, "periodo"), criado_por: membroId,
  });
  return fim(projetoId, error, "Objetivo criado. Agora adicione os resultados-chave.");
}

export async function criarKR(projetoId: number, _: Estado, f: FormData): Promise<Estado> {
  const { supabase } = await ctx();
  const titulo = txt(f, "titulo");
  const meta = numero(f, "meta");
  const inicial = numero(f, "valor_inicial") ?? 0;
  if (!titulo) return { erro: "Descreva o resultado-chave." };
  if (meta === null || Number.isNaN(meta)) return { erro: "Informe a meta." };
  if (meta === inicial) return { erro: "A meta precisa ser diferente do valor inicial." };
  const { error } = await supabase.from("okr_krs").insert({
    objetivo_id: numero(f, "objetivo_id"), projeto_id: projetoId, titulo, unidade: txt(f, "unidade"),
    valor_inicial: inicial, meta, peso: numero(f, "peso") ?? 1, prazo: txt(f, "prazo"),
  });
  return fim(projetoId, error, "Resultado-chave adicionado.");
}

export async function fazerCheckin(projetoId: number, krId: number, _: Estado, f: FormData): Promise<Estado> {
  const { supabase, membroId } = await ctx();
  const valor = numero(f, "valor");
  if (valor === null || Number.isNaN(valor)) return { erro: "Informe o valor atual." };
  const { error } = await supabase.from("okr_checkins").insert({
    kr_id: krId, valor, comentario: txt(f, "comentario"), confianca: numero(f, "confianca"), registrado_por: membroId,
  });
  return fim(projetoId, error, "Check-in registrado.");
}

export async function adicionarNaEquipe(projetoId: number, _: Estado, f: FormData): Promise<Estado> {
  const { supabase } = await ctx();
  const membroId = numero(f, "membro_id");
  if (!membroId) return { erro: "Escolha a pessoa." };
  const { error } = await supabase.from("projeto_membros").insert({ projeto_id: projetoId, membro_id: membroId, funcao: txt(f, "funcao") });
  if (error?.code === "23505") return { erro: "Essa pessoa já está nessa função no projeto." };
  return fim(projetoId, error, "Equipe atualizada.");
}

export async function removerDaEquipe(projetoId: number, membroId: number, funcao: string) {
  const { supabase } = await ctx();
  await supabase.from("projeto_membros").delete().eq("projeto_id", projetoId).eq("membro_id", membroId).eq("funcao", funcao);
  revalidatePath(`/projetos/${projetoId}`);
  revalidatePath("/");
}

export async function registrarAvaliacao(projetoId: number, _: Estado, f: FormData): Promise<Estado> {
  const { supabase, membroId } = await ctx();
  const valor = numero(f, "valor");
  if (valor === null || Number.isNaN(valor)) return { erro: "Informe o valor da avaliação." };
  const { error } = await supabase.from("avaliacoes_cs").insert({
    projeto_id: projetoId, tipo: txt(f, "tipo"), etapa: txt(f, "etapa") ?? "final", valor,
    observacao: txt(f, "observacao"), registrado_por: membroId,
  });
  return fim(projetoId, error, "Avaliação registrada.");
}

export async function atualizarIndicadores(projetoId: number, _: Estado, f: FormData): Promise<Estado> {
  const { supabase } = await ctx();
  const { error, count } = await supabase.from("projetos").update({
    idp: numero(f, "idp"), eficiencia_okr: numero(f, "eficiencia_okr"), eficiencia_por_membro: numero(f, "eficiencia_por_membro"),
  }, { count: "exact" }).eq("id", projetoId);
  if (!error && !count) return { erro: "Seu perfil não pode alterar os indicadores deste projeto." };
  return fim(projetoId, error, "Indicadores atualizados.");
}

export async function mudarStatusProjeto(projetoId: number, _: Estado, f: FormData): Promise<Estado> {
  const { supabase } = await ctx();
  const { error, count } = await supabase.from("projetos").update({ status: txt(f, "status") }, { count: "exact" }).eq("id", projetoId);
  if (!error && !count) return { erro: "Seu perfil não pode mudar o status deste projeto." };
  return fim(projetoId, error, "Status atualizado.");
}

export async function criarIndicador(projetoId: number, _: Estado, f: FormData): Promise<Estado> {
  const { supabase, membroId } = await ctx();
  const nome = txt(f, "nome");
  if (!nome) return { erro: "Dê um nome ao indicador." };
  const { error } = await supabase.from("indicadores_personalizados").insert({
    projeto_id: projetoId, nome, unidade: txt(f, "unidade"), formula: txt(f, "formula"), meta: numero(f, "meta"),
    periodicidade: txt(f, "periodicidade"), sentido: txt(f, "sentido") ?? "maior_melhor", criado_por: membroId,
  });
  return fim(projetoId, error, "Indicador criado.");
}

export async function registrarMedicao(projetoId: number, indicadorId: number, _: Estado, f: FormData): Promise<Estado> {
  const { supabase, membroId } = await ctx();
  const valor = numero(f, "valor");
  if (valor === null || Number.isNaN(valor)) return { erro: "Informe o valor." };
  const { error } = await supabase.from("indicador_medicoes").insert({
    indicador_id: indicadorId, valor, referencia: txt(f, "referencia") ?? undefined, registrado_por: membroId,
  });
  return fim(projetoId, error, "Medição registrada.");
}

const linkDrive = (f: FormData) => {
  const v = txt(f, "drive_url");
  if (v === null) return { url: null };
  return /^https:\/\/(drive|docs)\.google\.com\//.test(v) ? { url: v } : { erro: "Cole um link do Google Drive (começa com https://drive.google.com/)." };
};

export async function salvarDriveProjeto(projetoId: number, _: Estado, f: FormData): Promise<Estado> {
  const { supabase } = await ctx();
  const l = linkDrive(f);
  if (l.erro) return { erro: l.erro };
  const { error, count } = await supabase.from("projetos").update({ drive_url: l.url }, { count: "exact" }).eq("id", projetoId);
  if (!error && !count) return { erro: "Só o gerente do projeto ou a diretoria podem mudar o Drive." };
  return fim(projetoId, error, l.url ? "Drive do projeto salvo." : "Link do Drive removido.");
}

export async function salvarDriveEtapa(projetoId: number, itemId: number, _: Estado, f: FormData): Promise<Estado> {
  const { supabase } = await ctx();
  const l = linkDrive(f);
  if (l.erro) return { erro: l.erro };
  const { error, count } = await supabase.from("escopo_itens").update({ drive_url: l.url }, { count: "exact" }).eq("id", itemId).eq("projeto_id", projetoId);
  if (!error && !count) return { erro: "Só o gerente do projeto ou a diretoria podem mudar o Drive." };
  return fim(projetoId, error, l.url ? "Pasta da etapa salva." : "Link removido.");
}

/** Troca o status do projeto direto do select (gerente, CS do projeto ou diretoria). */
export async function trocarStatusProjeto(projetoId: number, f: FormData) {
  const { supabase } = await ctx();
  await supabase.from("projetos").update({ status: txt(f, "status") }).eq("id", projetoId);
  revalidatePath(`/projetos/${projetoId}`);
  revalidatePath("/");
}
