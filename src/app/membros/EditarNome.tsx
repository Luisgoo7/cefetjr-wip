"use client";

import { useRef, useState, useTransition } from "react";
import { renomearMembro } from "./actions";

/** Nome do membro com edição no próprio lugar. */
export function EditarNome({ id, nome, className = "" }: { id: number; nome: string; className?: string }) {
  const [aberto, setAberto] = useState(false);
  const [erro, setErro] = useState<string>();
  const [salvando, iniciar] = useTransition();
  const botao = useRef<HTMLButtonElement>(null);

  const fechar = () => {
    setAberto(false);
    setErro(undefined);
    requestAnimationFrame(() => botao.current?.focus());
  };

  if (!aberto) {
    return (
      <span className="flex flex-wrap items-baseline gap-x-2">
        <span className={className}>{nome}</span>
        <button ref={botao} type="button" onClick={() => setAberto(true)} aria-label={`Editar nome de ${nome}`}
          className="alvo text-sm font-semibold text-petroleo hover:underline underline-offset-4">Editar</button>
      </span>
    );
  }
  return (
    <form className="flex flex-wrap items-center gap-2" onKeyDown={(e) => { if (e.key === "Escape" && !salvando) fechar(); }}
      onSubmit={(e) => {
        e.preventDefault();
        const novo = String(new FormData(e.currentTarget).get("nome") ?? "");
        setErro(undefined);
        iniciar(async () => {
          const r = await renomearMembro(id, novo).catch(() => ({ erro: "Sem conexão. Tente de novo." }));
          if (r?.erro) setErro(r.erro); else fechar();
        });
      }}>
      <input name="nome" defaultValue={nome} autoFocus required maxLength={120} aria-label={`Novo nome de ${nome}`} className="!w-64 max-w-full" />
      <button className="btn !py-1 !px-3" disabled={salvando} aria-busy={salvando}>{salvando ? "Salvando…" : "Salvar nome"}</button>
      <button type="button" className="btn btn-linha !py-1 !px-3" disabled={salvando} onClick={fechar}>Cancelar</button>
      {erro && <span role="alert" className="text-sm text-erro">{erro}</span>}
    </form>
  );
}
