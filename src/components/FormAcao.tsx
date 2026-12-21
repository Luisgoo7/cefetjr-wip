"use client";

import { startTransition, useActionState, useEffect, useRef } from "react";
import { Visto } from "./Visto";

type Estado = { erro?: string; ok?: string } | undefined;

/** Formulário ligado a uma Server Action, com retorno de erro/sucesso e limpeza após salvar. */
export function FormAcao({
  acao, botao, children, className = "", limpar = true,
}: {
  acao: (s: Estado, f: FormData) => Promise<Estado>;
  botao: string;
  children: React.ReactNode;
  className?: string;
  limpar?: boolean;
}) {
  const [estado, enviar, pendente] = useActionState(acao, undefined);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => { if (estado?.ok && limpar) ref.current?.reset(); }, [estado, limpar]);
  return (
    // onSubmit evita que o React limpe os campos quando a validação falha; action cobre o envio antes da página terminar de carregar
    <form ref={ref} action={enviar} className={className} onSubmit={(e) => {
      e.preventDefault();
      const dados = new FormData(e.currentTarget);
      startTransition(() => enviar(dados));
    }}>
      {children}
      <div className="flex items-center gap-3 mt-3">
        <button className="btn" disabled={pendente} aria-busy={pendente}>{pendente ? "Salvando…" : botao}</button>
        {estado?.erro && <p role="alert" className="text-sm text-erro">{estado.erro}</p>}
        {estado?.ok && <p role="status" className="text-sm text-ok inline-flex items-center gap-1.5"><Visto />{estado.ok}</p>}
      </div>
    </form>
  );
}
