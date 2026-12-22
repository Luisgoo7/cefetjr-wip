"use client";

import { useRef, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { Visto } from "./Visto";
import { salvarLogo } from "@/app/projetos/[id]/actions";

/** Gerente/diretoria escolhe a logo do cliente; ela vira a imagem do card do projeto no painel. */
export function UploadLogo({ projetoId, temLogo }: { projetoId: number; temLogo: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const [msg, setMsg] = useState<{ erro?: string; ok?: string }>();
  const [enviando, setEnviando] = useState(false);

  async function escolher(e: React.ChangeEvent<HTMLInputElement>) {
    const arq = e.target.files?.[0];
    e.target.value = "";
    if (!arq) return;
    if (!["image/png", "image/jpeg", "image/webp"].includes(arq.type)) return setMsg({ erro: "Use PNG, JPG ou WEBP." });
    if (arq.size > 5 * 1024 * 1024) return setMsg({ erro: "A logo passa de 5 MB." });
    setEnviando(true);
    setMsg(undefined);
    const ext = arq.type === "image/png" ? "png" : arq.type === "image/webp" ? "webp" : "jpg";
    const caminho = `${projetoId}/logo-${Date.now()}.${ext}`;
    const { error } = await supabaseBrowser().storage.from("projetos").upload(caminho, arq, { contentType: arq.type });
    if (error) {
      setEnviando(false);
      return setMsg({ erro: error.message.includes("security") ? "Só o gerente do projeto ou a diretoria podem trocar a logo." : error.message });
    }
    setMsg(await salvarLogo(projetoId, caminho));
    setEnviando(false);
  }

  return (
    <div className="flex items-center gap-3">
      <input ref={input} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={escolher} aria-label="Logo do cliente" />
      <button type="button" className="btn btn-linha" disabled={enviando} aria-busy={enviando} onClick={() => input.current?.click()}>
        {enviando ? "Enviando…" : temLogo ? "Trocar logo do cliente" : "Adicionar logo do cliente"}
      </button>
      {msg?.erro && <p role="alert" className="text-sm text-erro">{msg.erro}</p>}
      {msg?.ok && <p role="status" className="text-sm text-ok inline-flex items-center gap-1.5"><Visto />{msg.ok}</p>}
    </div>
  );
}
