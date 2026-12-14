"use client";

import { useActionState, useEffect, useRef } from "react";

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
    <form ref={ref} action={enviar} className={className}>
      {children}
      <div className="flex items-center gap-3 mt-3">
        <button className="btn" disabled={pendente}>{pendente ? "Salvando…" : botao}</button>
        {estado?.erro && <p role="alert" className="text-sm text-erro">{estado.erro}</p>}
        {estado?.ok && <p role="status" className="text-sm text-ok">{estado.ok}</p>}
      </div>
    </form>
  );
}
