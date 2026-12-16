"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase/server";
import { STATUS_PROJETO } from "@/lib/formato";

type Estado = { erro?: string; ok?: string } | undefined;
const txt = (f: FormData, k: string) => String(f.get(k) ?? "").trim() || null;

export async function criarProjeto(_: Estado, f: FormData): Promise<Estado> {
  const supabase = await supabaseServer();
  const nome = txt(f, "nome")?.replace(/\s+/g, " ");
  const inicio = txt(f, "inicio"), termino = txt(f, "termino"), drive = txt(f, "drive_url");
  const contrato = txt(f, "contrato_url"), escopo = txt(f, "escopo_url");
  const status = txt(f, "status") ?? "Em andamento";
  const previstoTxt = txt(f, "total_previsto");
  const previsto = previstoTxt === null ? null : Number(previstoTxt.replace(",", "."));
  if (!nome) return { erro: "Dê um nome ao projeto." };
  if (inicio && termino && termino < inicio) return { erro: "O término não pode ser antes do início." };
  if (Number.isNaN(previsto)) return { erro: "O total previsto precisa ser um número." };
  if (drive && !/^https:\/\/(drive|docs)\.google\.com\//.test(drive)) return { erro: "A pasta precisa ser um link do Google Drive." };
  if ([contrato, escopo].some((l) => l && !/^https:\/\/\S+$/.test(l))) return { erro: "Os links de contrato e escopo começam com https://" };
  if (!STATUS_PROJETO.includes(status)) return { erro: "Status inválido." };

  const { data: novo, error } = await supabase.from("projetos").insert({
    nome, servico: txt(f, "servico"), inicio, termino, status, drive_url: drive, origem: "app",
    total_previsto: previsto, interno: f.get("interno") === "on",
  }).select("id").single();
  if (error) return { erro: error.code === "23505" ? "Já existe um projeto com esse nome." : error.code === "42501" ? "Seu perfil não pode criar projetos." : error.message };

  // daqui em diante o projeto já existe: o que falhar é avisado na ficha dele
  const { data: eu } = await supabase.rpc("eu").maybeSingle<{ membro_id: number }>();
  const equipe = (["gerente", "cs", "consultor"] as const).flatMap((fn) =>
    [...new Set(f.getAll(fn).map(Number).filter(Boolean))].map((membro_id) => ({ projeto_id: novo.id, membro_id, funcao: fn })));
  let falhou = false;
  if (equipe.length) falhou = !!(await supabase.from("projeto_membros").insert(equipe)).error;
  for (const [tipo, titulo, link_url] of [["contrato", "Contrato", contrato], ["escopo", "Escopo", escopo]]) {
    if (!link_url) continue;
    const r = await supabase.from("projeto_documentos").insert({ projeto_id: novo.id, tipo, titulo, link_url, enviado_por: eu?.membro_id });
    falhou = !!r.error || falhou;
  }
  revalidatePath("/");
  redirect(`/projetos/${novo.id}?aba=ficha${falhou ? "&aviso=incompleto" : ""}`);
}
