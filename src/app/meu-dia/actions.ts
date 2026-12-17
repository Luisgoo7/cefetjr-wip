"use server";

import { revalidatePath } from "next/cache";
import { supabaseServer } from "@/lib/supabase/server";

type Estado = { erro?: string; ok?: string } | undefined;

/** Esconde o alerta por 7 dias (ou até a situação mudar, porque a chave muda junto). */
export async function dispensarAlerta(chave: string): Promise<Estado> {
  const supabase = await supabaseServer();
  const { data: eu } = await supabase.rpc("eu").maybeSingle<{ membro_id: number }>();
  if (!eu) return { erro: "Sessão expirada. Entre de novo." };
  const ate = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);
  const { error } = await supabase.from("alertas_dispensados").upsert({ membro_id: eu.membro_id, chave, ate });
  if (error) return { erro: "Não foi possível dispensar o alerta." };
  revalidatePath("/meu-dia");
  return { ok: "Alerta dispensado por 7 dias." };
}
