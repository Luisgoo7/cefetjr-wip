"use client";

import { useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { Visto } from "./Visto";
import { registrarDocumento } from "@/app/projetos/[id]/actions";

const ACEITOS = ".pdf,.doc,.docx,.ppt,.pptx,.xlsx,.png,.jpg,.jpeg";

/** Envia o arquivo direto do navegador para o Storage (bucket privado) e registra o documento. */
export function UploadDocumento({ projetoId }: { projetoId: number }) {
  const [msg, setMsg] = useState<{ erro?: string; ok?: string }>();
  const [enviando, setEnviando] = useState(false);

  async function enviar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    const arquivo = f.get("arquivo") as File | null;
    if (!arquivo || !arquivo.size) return setMsg({ erro: "Escolha um arquivo." });
    if (arquivo.size > 25 * 1024 * 1024) return setMsg({ erro: "O arquivo passa de 25 MB." });
    setEnviando(true);
    setMsg(undefined);
    const limpo = arquivo.name.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^\w.-]+/g, "-");
    const caminho = `${projetoId}/${Date.now()}-${limpo}`;
    const { error } = await supabaseBrowser().storage.from("projetos").upload(caminho, arquivo, { contentType: arquivo.type });
    if (error) {
      setEnviando(false);
      return setMsg({ erro: error.message.includes("security") ? "Só o gerente do projeto ou a diretoria podem anexar." : error.message });
    }
    const titulo = String(f.get("titulo") || arquivo.name);
    const r = await registrarDocumento(projetoId, titulo, caminho, String(f.get("tipo") || "escopo"));
    setEnviando(false);
    setMsg(r);
    if (r?.ok) form.reset();
  }

  return (
    <form onSubmit={enviar} className="grid sm:grid-cols-[1fr_9rem] gap-2">
      <input name="titulo" placeholder="Título (ex.: Escopo assinado v2)" aria-label="Título do documento" />
      <select name="tipo" aria-label="Tipo do documento" defaultValue="escopo">
        <option value="escopo">Escopo</option>
        <option value="proposta">Proposta</option>
        <option value="contrato">Contrato</option>
        <option value="entrega">Entrega</option>
        <option value="outro">Outro</option>
      </select>
      <input name="arquivo" type="file" accept={ACEITOS} aria-label="Arquivo" className="sm:col-span-2 !p-1.5" />
      <div className="sm:col-span-2 flex items-center gap-3">
        <button className="btn" disabled={enviando} aria-busy={enviando}>{enviando ? "Enviando…" : "Anexar documento"}</button>
        {msg?.erro && <p role="alert" className="text-sm text-erro">{msg.erro}</p>}
        {msg?.ok && <p role="status" className="text-sm text-ok inline-flex items-center gap-1.5"><Visto />{msg.ok}</p>}
      </div>
    </form>
  );
}
