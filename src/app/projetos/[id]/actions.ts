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

function fim(projetoId: number | null, error: { message: string } | null, ok: string): Estado {
  if (error) {
    const sem = error.message.includes("row-level security") || error.message.includes("42501") || error.message.includes("permission");
    return { erro: sem ? "Seu perfil não pode fazer essa alteração neste projeto." : error.message };
  }
  if (projetoId !== null) revalidatePath(`/projetos/${projetoId}`);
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
  return fim(projetoId, error, "Registro adicionado ao Diário.");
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

export async function mudarStatusItem(projetoId: number, itemId: number, f: FormData): Promise<Estado> {
  const { supabase } = await ctx();
  const status = txt(f, "status") ?? "nao_iniciado";
  const { error, count } = await supabase.from("escopo_itens").update({
    status, concluido_em: status === "concluido" ? new Date().toISOString().slice(0, 10) : null,
  }, { count: "exact" }).eq("id", itemId).eq("projeto_id", projetoId);
  if (!error && !count) return { erro: SEM_ESCOPO };
  return fim(projetoId, error, "Status atualizado.");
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

export async function criarIndicador(projetoId: number | null, _: Estado, f: FormData): Promise<Estado> {
  const { supabase, membroId } = await ctx();
  const nome = txt(f, "nome");
  if (!nome) return { erro: "Dê um nome ao indicador." };
  const { error } = await supabase.from("indicadores_personalizados").insert({
    projeto_id: projetoId, nome, unidade: txt(f, "unidade"), formula: txt(f, "formula"), meta: numero(f, "meta"),
    periodicidade: txt(f, "periodicidade"), sentido: txt(f, "sentido") ?? "maior_melhor", criado_por: membroId,
  });
  return fim(projetoId, error, "Indicador criado.");
}

export async function registrarMedicao(projetoId: number | null, indicadorId: number, _: Estado, f: FormData): Promise<Estado> {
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
export async function trocarStatusProjeto(projetoId: number, f: FormData): Promise<Estado> {
  const { supabase } = await ctx();
  const { error, count } = await supabase.from("projetos").update({ status: txt(f, "status") }, { count: "exact" }).eq("id", projetoId);
  if (!error && !count) return { erro: "Seu perfil não pode mudar o status deste projeto." };
  return fim(projetoId, error, "Status do projeto atualizado.");
}

/* ---------- OKRs: editar e excluir ---------- */

const SEM_OKR = "Só o gerente do projeto ou a diretoria editam os OKRs.";

export async function editarObjetivo(projetoId: number, objetivoId: number, _: Estado, f: FormData): Promise<Estado> {
  const { supabase } = await ctx();
  const titulo = txt(f, "titulo");
  if (f.has("titulo") && !titulo) return { erro: "Escreva o objetivo." };
  const { error, count } = await supabase.from("okr_objetivos").update({
    ...(titulo ? { titulo } : {}), descricao: txt(f, "descricao"), periodo: txt(f, "periodo"),
  }, { count: "exact" }).eq("id", objetivoId).eq("projeto_id", projetoId);
  if (!error && !count) return { erro: SEM_OKR };
  return fim(projetoId, error, "Objetivo atualizado.");
}

export async function excluirObjetivo(projetoId: number, objetivoId: number): Promise<Estado> {
  const { supabase } = await ctx();
  const { error, count } = await supabase.from("okr_objetivos").delete({ count: "exact" }).eq("id", objetivoId).eq("projeto_id", projetoId);
  if (!error && !count) return { erro: SEM_OKR };
  return fim(projetoId, error, "Objetivo excluído.");
}

export async function editarKR(projetoId: number, krId: number, _: Estado, f: FormData): Promise<Estado> {
  const { supabase } = await ctx();
  const titulo = txt(f, "titulo");
  const meta = numero(f, "meta");
  const inicial = numero(f, "valor_inicial") ?? 0;
  const peso = numero(f, "peso") ?? 1;
  if (!titulo) return { erro: "Descreva o resultado-chave." };
  if (meta === null || Number.isNaN(meta) || Number.isNaN(inicial)) return { erro: "Informe início e meta em números." };
  if (meta === inicial) return { erro: "A meta precisa ser diferente do valor inicial." };
  if (!(peso > 0)) return { erro: "O peso precisa ser maior que zero." };
  const { error, count } = await supabase.from("okr_krs").update({
    titulo, meta, valor_inicial: inicial, unidade: txt(f, "unidade"), prazo: txt(f, "prazo"), peso,
  }, { count: "exact" }).eq("id", krId).eq("projeto_id", projetoId);
  if (!error && !count) return { erro: SEM_OKR };
  return fim(projetoId, error, "Resultado-chave atualizado.");
}

export async function excluirKR(projetoId: number, krId: number): Promise<Estado> {
  const { supabase } = await ctx();
  const { error, count } = await supabase.from("okr_krs").delete({ count: "exact" }).eq("id", krId).eq("projeto_id", projetoId);
  if (!error && !count) return { erro: SEM_OKR };
  return fim(projetoId, error, "Resultado-chave excluído.");
}

/* ---------- Ficha ---------- */

export async function salvarFicha(projetoId: number, _: Estado, f: FormData): Promise<Estado> {
  const { supabase } = await ctx();
  const nome = txt(f, "nome");
  const inicio = txt(f, "inicio"), termino = txt(f, "termino");
  const previsto = numero(f, "total_previsto"), executado = numero(f, "total_executado");
  const pipe = txt(f, "pipefy_pipe_id");
  if (!nome) return { erro: "O projeto precisa de um nome." };
  if (inicio && termino && termino < inicio) return { erro: "O término não pode ser antes do início." };
  if (Number.isNaN(previsto) || Number.isNaN(executado)) return { erro: "Previsto e executado precisam ser números." };
  if (pipe && !/^\d+$/.test(pipe)) return { erro: "O pipe do Pipefy é só o número que aparece no link do pipe." };
  const { error, count } = await supabase.from("projetos").update({
    nome, servico: txt(f, "servico"), inicio, termino, total_previsto: previsto, total_executado: executado,
    interno: f.get("interno") === "on", pipefy_pipe_id: pipe,
  }, { count: "exact" }).eq("id", projetoId);
  if (error?.code === "23505") return { erro: "Já existe um projeto com esse nome." };
  if (!error && !count) return { erro: "Seu perfil não pode editar a ficha deste projeto." };
  return fim(projetoId, error, "Ficha salva.");
}

export async function anexarLink(projetoId: number, _: Estado, f: FormData): Promise<Estado> {
  const { supabase, membroId } = await ctx();
  const link = txt(f, "link_url");
  if (!link || !/^https:\/\/\S+$/.test(link)) return { erro: "Cole um link que comece com https://" };
  const tipo = txt(f, "tipo") ?? "escopo";
  const { error } = await supabase.from("projeto_documentos").insert({
    projeto_id: projetoId, titulo: txt(f, "titulo") ?? `${tipo[0].toUpperCase()}${tipo.slice(1)} (link)`, tipo, link_url: link, enviado_por: membroId,
  });
  return fim(projetoId, error, "Link anexado.");
}

export async function arquivarProjeto(projetoId: number, arquivar: boolean): Promise<Estado> {
  const { supabase, membroId } = await ctx();
  const { error, count } = await supabase.from("projetos").update({
    arquivado_em: arquivar ? new Date().toISOString() : null, arquivado_por: arquivar ? membroId : null,
  }, { count: "exact" }).eq("id", projetoId);
  if (!error && !count) return { erro: "Só a diretoria arquiva projetos." };
  return fim(projetoId, error, arquivar ? "Projeto arquivado." : "Projeto desarquivado.");
}

/* ---------- Health score (CS) ---------- */

export async function registrarHealth(projetoId: number, _: Estado, f: FormData): Promise<Estado> {
  const { supabase, membroId } = await ctx();
  const nota = numero(f, "nota");
  if (nota === null || !Number.isInteger(nota) || nota < 0 || nota > 100) return { erro: "A nota vai de 0 a 100, sem vírgula." };
  const { error } = await supabase.from("health_scores").insert({ projeto_id: projetoId, nota, motivo: txt(f, "motivo"), registrado_por: membroId });
  return fim(projetoId, error, "Health score registrado.");
}

/* ---------- Corrigir lançamentos ---------- */

const SEM_ESCOPO = "Só o gerente, o CS do projeto ou a diretoria mexem no escopo.";

/** Erro de "nenhuma linha mudou": o RLS escondeu a linha (sem permissão ou fora do prazo de correção). */
async function salvo(projetoId: number, r: { error: { message: string } | null; count: number | null }, semPermissao: string, ok: string) {
  if (!r.error && !r.count) return { erro: semPermissao } satisfies Estado;
  return fim(projetoId, r.error, ok);
}

export async function editarItemEscopo(projetoId: number, itemId: number, _: Estado, f: FormData): Promise<Estado> {
  const { supabase } = await ctx();
  const titulo = txt(f, "titulo");
  const peso = numero(f, "peso") ?? 1;
  const pai = numero(f, "pai_id");
  if (!titulo) return { erro: "Dê um nome ao item." };
  if (!(peso > 0)) return { erro: "O peso precisa ser maior que zero." };
  if (pai === itemId) return { erro: "Um item não pode ficar dentro dele mesmo." };
  // só os campos que vieram no formulário (macroetapa não tem peso, responsável nem macroetapa-pai)
  const campos: Record<string, unknown> = { titulo };
  if (f.has("prazo")) campos.prazo = txt(f, "prazo");
  if (f.has("peso")) campos.peso = peso;
  if (f.has("descricao")) campos.descricao = txt(f, "descricao");
  if (f.has("pai_id")) campos.pai_id = pai;
  if (f.has("responsavel_id")) campos.responsavel_id = numero(f, "responsavel_id");
  const r = await supabase.from("escopo_itens").update(campos, { count: "exact" }).eq("id", itemId).eq("projeto_id", projetoId);
  return salvo(projetoId, r, SEM_ESCOPO, "Item atualizado.");
}

export async function excluirItemEscopo(projetoId: number, itemId: number): Promise<Estado> {
  const { supabase } = await ctx();
  const r = await supabase.from("escopo_itens").delete({ count: "exact" }).eq("id", itemId).eq("projeto_id", projetoId);
  return salvo(projetoId, r, SEM_ESCOPO, "Item excluído.");
}

const SEM_DIARIO = "Você só corrige os seus registros, até 24h depois de lançar. Depois disso, peça à diretoria.";

export async function editarRegistro(projetoId: number, registroId: number, _: Estado, f: FormData): Promise<Estado> {
  const { supabase } = await ctx();
  const titulo = txt(f, "titulo");
  if (!titulo) return { erro: "Dê um título ao registro." };
  const r = await supabase.from("projeto_registros").update({
    tipo: txt(f, "tipo") ?? "nota", titulo, descricao: txt(f, "descricao"), ...(txt(f, "data") ? { data_referencia: txt(f, "data") } : {}),
  }, { count: "exact" }).eq("id", registroId).eq("projeto_id", projetoId).eq("automatico", false);
  return salvo(projetoId, r, SEM_DIARIO, "Registro corrigido.");
}

export async function excluirRegistro(projetoId: number, registroId: number): Promise<Estado> {
  const { supabase } = await ctx();
  const r = await supabase.from("projeto_registros").delete({ count: "exact" }).eq("id", registroId).eq("projeto_id", projetoId);
  return salvo(projetoId, r, SEM_DIARIO, "Registro excluído.");
}

const SEM_SATISFACAO = "Só o CS do projeto ou a diretoria corrigem a satisfação do cliente.";

export async function editarAvaliacao(projetoId: number, avaliacaoId: number, _: Estado, f: FormData): Promise<Estado> {
  const { supabase } = await ctx();
  const valor = numero(f, "valor");
  if (valor === null || Number.isNaN(valor)) return { erro: "Informe o valor da avaliação." };
  const r = await supabase.from("avaliacoes_cs").update({
    valor, etapa: txt(f, "etapa") ?? "final", observacao: txt(f, "observacao"),
  }, { count: "exact" }).eq("id", avaliacaoId).eq("projeto_id", projetoId).eq("origem", "app");
  return salvo(projetoId, r, SEM_SATISFACAO, "Avaliação corrigida.");
}

export async function excluirAvaliacao(projetoId: number, avaliacaoId: number): Promise<Estado> {
  const { supabase } = await ctx();
  const r = await supabase.from("avaliacoes_cs").delete({ count: "exact" }).eq("id", avaliacaoId).eq("projeto_id", projetoId).eq("origem", "app");
  return salvo(projetoId, r, SEM_SATISFACAO, "Avaliação excluída.");
}

export async function editarHealth(projetoId: number, healthId: number, _: Estado, f: FormData): Promise<Estado> {
  const { supabase } = await ctx();
  const nota = numero(f, "nota");
  if (nota === null || !Number.isInteger(nota) || nota < 0 || nota > 100) return { erro: "A nota vai de 0 a 100, sem vírgula." };
  const r = await supabase.from("health_scores").update({ nota, motivo: txt(f, "motivo") }, { count: "exact" })
    .eq("id", healthId).eq("projeto_id", projetoId);
  return salvo(projetoId, r, "Só quem registrou ou a diretoria corrigem este health score.", "Health score corrigido.");
}

export async function excluirHealth(projetoId: number, healthId: number): Promise<Estado> {
  const { supabase } = await ctx();
  const r = await supabase.from("health_scores").delete({ count: "exact" }).eq("id", healthId).eq("projeto_id", projetoId);
  return salvo(projetoId, r, "Só quem registrou ou a diretoria excluem este health score.", "Health score excluído.");
}

const SEM_MEDICAO = "Só quem criou o indicador, o CS do projeto ou a diretoria corrigem as medições.";

export async function editarMedicao(projetoId: number | null, medicaoId: number, _: Estado, f: FormData): Promise<Estado> {
  const { supabase } = await ctx();
  const valor = numero(f, "valor");
  if (valor === null || Number.isNaN(valor)) return { erro: "Informe o valor." };
  const { error, count } = await supabase.from("indicador_medicoes").update({
    valor, ...(txt(f, "referencia") ? { referencia: txt(f, "referencia") } : {}),
  }, { count: "exact" }).eq("id", medicaoId);
  if (!error && !count) return { erro: SEM_MEDICAO };
  return fim(projetoId, error, "Medição corrigida.");
}

export async function excluirMedicao(projetoId: number | null, medicaoId: number): Promise<Estado> {
  const { supabase } = await ctx();
  const { error, count } = await supabase.from("indicador_medicoes").delete({ count: "exact" }).eq("id", medicaoId);
  if (!error && !count) return { erro: SEM_MEDICAO };
  return fim(projetoId, error, "Medição excluída.");
}

export async function excluirCheckin(projetoId: number, checkinId: number): Promise<Estado> {
  const { supabase } = await ctx();
  const r = await supabase.from("okr_checkins").delete({ count: "exact" }).eq("id", checkinId);
  return salvo(projetoId, r, "Só quem fez o check-in ou a diretoria podem excluí-lo.", "Check-in excluído. O KR voltou ao valor do check-in anterior.");
}
