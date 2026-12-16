"use server";

import { revalidatePath } from "next/cache";
import { supabaseServer } from "@/lib/supabase/server";

export async function salvarPermissao(papel: string, recurso: string, permitido: boolean): Promise<{ erro?: string }> {
  const supabase = await supabaseServer();
  const { data: eu } = await supabase.rpc("eu").maybeSingle<{ membro_id: number; papel: string }>();
  if (eu?.papel !== "diretor") return { erro: "Só a diretoria muda as permissões." };
  const { error } = await supabase.from("permissoes_papel").upsert({
    papel, recurso, permitido, atualizado_por: eu.membro_id, atualizado_em: new Date().toISOString(),
  });
  if (error) return { erro: "Não foi possível salvar. Tente de novo." };
  revalidatePath("/", "layout");
  return {};
}
